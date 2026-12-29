import { postImageFolder } from "@/lib/cleanImages";
import { countUp, readCount, todayInJapan } from "@/lib/counter";

// 記事に載せる画像を、Cloudflare Workers AI に作ってもらう
// キーが設定されていなければ、画像なしで動く

const model = "@cf/black-forest-labs/flux-1-schnell";
// 絵柄はここで決めて、どの画像にも同じものを付ける。変えたいときは、この文を書きかえる
// 細い線とすっきりした影のアニメ調に、澄んだ光と、カメラで切り取ったような構図を足す
const style = [
  "Polished modern Japanese anime key visual, background art only",
  "thin crisp clean lines, smooth cel shading with soft gradients, pale tinted shadows instead of black",
  "bright high-key exposure, translucent airy light, one dominant light color washing over the whole scene, glassy highlights, gentle bloom, slight chromatic fringe",
  "cinematic camera framing, large blurred foreground object, detailed distant background",
  "no people, no characters, no text, no logo",
].join(". ");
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
          prompt: `${prompt.slice(0, 600)} ${style}.`, // 長すぎると後ろが切れるので、場面を先に書く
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
