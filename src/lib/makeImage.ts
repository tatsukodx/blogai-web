import { postImageFolder } from "@/lib/cleanImages";
import { countUp, readCount, todayInJapan } from "@/lib/counter";

// 記事に載せる画像を、Cloudflare Workers AI に作ってもらう
// キーが設定されていなければ、画像なしで動く

const model = "@cf/black-forest-labs/flux-1-schnell";
// 絵柄はここで決めて、どの画像にも同じものを付ける。変えたいときは、この文を書きかえる
// 前に書いた言葉ほど強く効くので、アニメの絵だということを、場面より先に伝える
const styleLead =
  "Hand-drawn 2D anime background illustration, flat cel shading, thin clean line art of:";
const style = [
  "Bright pastel colors, simplified shapes, pale tinted shadows, translucent airy light, one dominant light color washing over the whole scene, glassy highlights, gentle bloom",
  // 横長に切り抜くとき上下が消えるので、主役を真ん中に収めてもらう
  "Wide view, the main subject whole and in the exact center, plenty of empty space above and below",
  "An empty, unpopulated, quiet scene with plain unmarked surfaces",
].join(". ");
// 場面の説明にあると、写真のような絵になってしまう言葉
const photoWords =
  /\b(?:(?:photo-?|hyper-?|ultra-?)?realistic(?:ally)?|photographic|cinematic|dslr|bokeh|\d+ ?mm(?: lens)?|shot (?:on|with) [^,.]*)\b/gi;
const toPrompt = (scene: string) =>
  `${styleLead} ${scene.replace(photoWords, "").replace(/ {2,}/g, " ").slice(0, 600)} ${style}.`;
const steps = 6; // 描きこみの回数 (最大8)。増やすと細かくなるが、1日に作れる枚数は減る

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

// 英語の説明から画像を作って保存し、URLを返す。失敗したら null (文字だけになる)
export const makeImage = async (
  prompt: string,
  quota?: Quota,
): Promise<string | null> => {
  const { accountId, token } = settings();
  if (!accountId || !token) return null;
  try {
    const response = await fetch(
      `https://api.cloudflare.com/client/v4/accounts/${encodeURIComponent(accountId)}/ai/run/${model}`,
      {
        method: "POST",
        headers: {
          Authorization: `Bearer ${token}`,
          "Content-Type": "application/json",
        },
        body: JSON.stringify({
          prompt: toPrompt(prompt),
          steps,
        }),
        signal: AbortSignal.timeout(timeout),
      },
    );
    if (!response.ok) {
      console.warn("画像の作成:", response.status, await response.text());
      return null;
    }
    const { result } = (await response.json()) as {
      result?: { image?: string };
    };
    if (!result?.image) return null;
    const id = crypto.randomUUID();
    const data = await shrink(Buffer.from(result.image, "base64"));
    if (!(await postImageFolder.save(id, data))) return null;
    if (quota) await countUp(counterId(quota), 24 * 60); // 失敗した分は数えない
    console.log("画像の作成: できました");
    return `/api/images/${id}`;
  } catch (e) {
    console.warn("画像の作成:", e instanceof Error ? e.message : e);
    return null;
  }
};
