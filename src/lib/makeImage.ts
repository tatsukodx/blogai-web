import { postImageFolder } from "@/lib/cleanImages";
import { countUp, readCount, todayInJapan } from "@/lib/counter";

// 記事に載せる画像を、Cloudflare Workers AI に作ってもらう
// キーが設定されていなければ、画像なしで動く

const model = "@cf/black-forest-labs/flux-1-schnell";
const dailyImages = 10; // 1日に作る枚数の上限 (データベースの容量の節約)
const timeout = 30_000;

const settings = () => ({
  accountId: process.env.CLOUDFLARE_ACCOUNT_ID?.trim(),
  token: process.env.CLOUDFLARE_API_TOKEN?.trim(),
});
const counterId = () => `made-image:${todayInJapan()}`;

// 今日はまだ画像を作れるか
export const canMakeImage = async (): Promise<boolean> => {
  const { accountId, token } = settings();
  return !!accountId && !!token && (await readCount(counterId())) < dailyImages;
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

// 英語の説明から画像を作って保存し、URLを返す。失敗したら null (文字だけの記事になる)
export const makeImage = async (prompt: string): Promise<string | null> => {
  const { accountId, token } = settings();
  if (!accountId || !token) return null;
  try {
    if ((await countUp(counterId(), 24 * 60)) > dailyImages) return null;
    const response = await fetch(
      `https://api.cloudflare.com/client/v4/accounts/${encodeURIComponent(accountId)}/ai/run/${model}`,
      {
        method: "POST",
        headers: {
          Authorization: `Bearer ${token}`,
          "Content-Type": "application/json",
        },
        body: JSON.stringify({
          prompt: prompt.slice(0, 1000),
          steps: 4,
          seed: Math.floor(Math.random() * 1_000_000_000), // 毎回ちがう絵にする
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
    return (await postImageFolder.save(id, data)) ? `/api/images/${id}` : null;
  } catch (e) {
    console.warn("画像の作成:", e instanceof Error ? e.message : e);
    return null;
  }
};
