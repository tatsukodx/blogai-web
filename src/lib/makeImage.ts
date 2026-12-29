import { postImageFolder } from "@/lib/cleanImages";
import { countUp, readCount, todayInJapan } from "@/lib/counter";

// 記事に載せる画像を、Cloudflare Workers AI に作ってもらう
// キーが設定されていなければ、画像なしで動く

// 絵柄はここで決めて、どの画像にも同じものを付ける。変えたいときは、この文を書きかえる
// 前に書いた言葉ほど強く効くので、アニメ映画の背景だということを、場面より先に伝える
const styleLead =
  "A background painting from a modern Japanese slice-of-life anime film, framed like a casual snapshot someone took while standing there:";
const style = [
  // 視点: 人の目の高さで、その場にいるように見せる
  "True-to-life perspective from a human viewpoint, with correct scale, converging lines and natural overlap; objects near the edges are cut off by the frame, and the subject sits off-center among ordinary surroundings",
  // 光と色: 光源の色で全体を染め、影には違う色を入れる
  "The color of the light tints the whole picture, and the shadows lean toward a contrasting hue, giving a tender, nostalgic mood like a remembered moment; rich but natural colors, soft even exposure from one believable source",
  // 透明感と質感
  "Clean clear air, subtle reflections only where a surface is really glossy, fine soft brushwork, each surface with its own quiet texture, gently used but clean",
  // 輪郭: 黒い線で囲まず、色と光で形を出す
  "Forms are shaped by light and color, with edges drawn only as faint hairline strokes in a slightly darker shade of each object's own color",
  "Unpopulated, with plain unmarked surfaces",
].join(". ");
// 場面の説明にあると、写真のような絵や、光りすぎた絵になってしまう言葉
const photoWords =
  /\b(?:(?:photo-?|hyper-?|ultra-?)?realistic(?:ally)?|photographic|cinematic|glowing|sparkl(?:ing|es?)|magical|dreamy|ethereal|dslr|bokeh|\d+ ?mm(?: lens)?|shot (?:on|with) [^,.]*)\b/gi;
const toPrompt = (scene: string) =>
  `${styleLead} ${scene.replace(photoWords, "").replace(/ {2,}/g, " ").slice(0, 600)} ${style}.`;

// 使う画像AI。上から順に試す。1枚で使う無料枠は、1つ目が約104、2つ目が約77 (1日に10,000まで)
const models: { name: string; toBody: (prompt: string) => BodyInit }[] = [
  {
    name: "flux-2-klein-4b",
    // 横長のまま作れる。このAIには、フォームの形で送る決まり
    toBody: (prompt) => {
      const form = new FormData();
      form.append("prompt", prompt);
      form.append("width", "1344");
      form.append("height", "768");
      return form;
    },
  },
  {
    name: "flux-1-schnell",
    toBody: (prompt) =>
      new Blob([JSON.stringify({ prompt, steps: 6 })], {
        type: "application/json",
      }),
  },
];

// 1日に作る枚数の上限。key ごとに数える。決めなければ上限なし
// (Cloudflare の無料枠を使い切った日は、作るのに失敗して文字だけになる)
type Quota = { key: string; limit: number };
const timeout = 30_000;

const settings = () => ({
  accountId: process.env.CLOUDFLARE_ACCOUNT_ID?.trim(),
  token: process.env.CLOUDFLARE_API_TOKEN?.trim(),
});
const counterId = ({ key }: Quota) => `saved-image:${key}:${todayInJapan()}`;

// 今日はまだ画像を作れるか
export const canMakeImage = async (quota?: Quota): Promise<boolean> => {
  const { accountId, token } = settings();
  if (!accountId || !token) return false;
  return !quota || (await readCount(counterId(quota))) < quota.limit;
};

// 記事に出る横長の形に切り抜き、小さくする。できなければ元のまま使う
const shrink = async (data: Buffer): Promise<Buffer> => {
  try {
    const { default: sharp } = await import("sharp");
    return await sharp(data)
      .resize(1024, 576, { fit: "cover" })
      .webp({ quality: 80 })
      .toBuffer();
  } catch (e) {
    console.warn("画像の圧縮:", e instanceof Error ? e.message : e);
    return data;
  }
};

// 1つの画像AIに頼む。失敗したら null
const requestImage = async (
  { name, toBody }: (typeof models)[number],
  prompt: string,
): Promise<Buffer | null> => {
  const { accountId, token } = settings();
  if (!accountId || !token) return null;
  try {
    const response = await fetch(
      `https://api.cloudflare.com/client/v4/accounts/${encodeURIComponent(accountId)}/ai/run/@cf/black-forest-labs/${name}`,
      {
        method: "POST",
        // Content-Type は、body の形に合わせて自動で付く
        headers: { Authorization: `Bearer ${token}` },
        body: toBody(prompt),
        signal: AbortSignal.timeout(timeout),
      },
    );
    if (!response.ok) {
      console.warn("画像の作成:", name, response.status, await response.text());
      return null;
    }
    const { result } = (await response.json()) as {
      result?: { image?: string };
    };
    return result?.image ? Buffer.from(result.image, "base64") : null;
  } catch (e) {
    console.warn("画像の作成:", name, e instanceof Error ? e.message : e);
    return null;
  }
};

// 英語の説明から画像を作って保存し、URLを返す。失敗したら null (文字だけになる)
export const makeImage = async (
  scene: string,
  quota?: Quota,
): Promise<string | null> => {
  const prompt = toPrompt(scene);
  for (const model of models) {
    const image = await requestImage(model, prompt);
    if (!image) continue;
    const id = crypto.randomUUID();
    if (!(await postImageFolder.save(id, await shrink(image)))) return null;
    if (quota) await countUp(counterId(quota), 24 * 60); // 失敗した分は数えない
    console.log("画像の作成: できました", model.name);
    return `/api/images/${id}`;
  }
  return null;
};
