import { prisma } from "@/lib/prisma";
import {
  downloadFile,
  hasStorage,
  removeFile,
  uploadFile,
} from "@/lib/storage";

// 画像の読み書き。「種類/ID」という名前で保存する
// 置き場所は Supabase Storage。鍵が設定されていなければデータベース
export const imageFolder = (name: string) => {
  const toKey = (id: string) => (/^[\w-]+$/.test(id) ? `${name}/${id}` : null);

  return {
    // 画像でなければ保存せずに false を返す
    save: async (id: string, data: Buffer): Promise<boolean> => {
      const key = toKey(id);
      const type = typeOf(data);
      if (!key || !type) return false;
      const bytes = new Uint8Array(data);
      if (hasStorage()) {
        try {
          await uploadFile(key, bytes, type);
          // 前の画像がデータベースに残っていると、そちらが出てしまう
          await prisma.storedImage.deleteMany({ where: { id: key } });
          return true;
        } catch (e) {
          // 入れられなければデータベースに置く。あとで moveImages が移してくれる
          console.warn(e instanceof Error ? e.message : e);
        }
      }
      await prisma.storedImage.upsert({
        where: { id: key },
        update: { data: bytes },
        create: { id: key, data: bytes },
      });
      return true;
    },
    // 引っ越し前の画像はデータベースにあるので、そちらから先に探す
    read: async (id: string) => {
      const key = toKey(id);
      if (!key) return null;
      const image = await prisma.storedImage.findUnique({ where: { id: key } });
      const data = image
        ? Buffer.from(image.data)
        : hasStorage()
          ? await downloadFile(key)
          : null;
      const type = data && typeOf(data);
      return type ? { data, type } : null;
    },
    remove: async (id: string) => {
      const key = toKey(id);
      if (!key) return;
      await prisma.storedImage.deleteMany({ where: { id: key } });
      if (hasStorage()) await removeFile(key);
    },
  };
};

const movePerTime = 15; // 1回に引っ越す枚数

// データベースに残っている画像を、少しずつ Storage へ移す
export const moveImages = async (): Promise<void> => {
  if (!hasStorage()) return;
  const images = await prisma.storedImage.findMany({ take: movePerTime });
  for (const { id, data } of images) {
    const type = typeOf(Buffer.from(data));
    if (!type) continue;
    await uploadFile(id, data, type);
    // 移している間に差し替えられていたら、消さずに次の回でやり直す
    await prisma.storedImage.deleteMany({ where: { id, data } });
  }
  if (images.length > 0) console.log(`画像の引っ越し: ${images.length}枚`);
};

// 先頭のバイトを見て、本当に画像かどうかを確かめる
const typeOf = (data: Buffer): string | null => {
  const text = (start: number, end: number) =>
    data.subarray(start, end).toString("latin1");
  if (text(0, 4) === "RIFF" && text(8, 12) === "WEBP") return "image/webp";
  if (text(1, 4) === "PNG") return "image/png";
  if (text(0, 4) === "GIF8") return "image/gif";
  if (data[0] === 0xff && data[1] === 0xd8) return "image/jpeg";
  return null;
};

// 中身が変わらない画像として返す。private は「途中のサーバーに残さない」の意味 (URL が変わらない限り、ブラウザが使い回す)
export const imageResponse = ({ data, type }: { data: Buffer; type: string }) =>
  new Response(new Uint8Array(data), {
    headers: {
      "Content-Type": type,
      "Cache-Control": "private, max-age=31536000, immutable",
      "X-Content-Type-Options": "nosniff",
    },
  });
