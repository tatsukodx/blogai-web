import { prisma } from "@/lib/prisma";

// 画像の読み書き。データベースに「種類/ID」という名前で保存する
export const imageFolder = (name: string) => {
  const toKey = (id: string) => (/^[\w-]+$/.test(id) ? `${name}/${id}` : null);

  return {
    // 画像でなければ保存せずに false を返す
    save: async (id: string, data: Buffer): Promise<boolean> => {
      const key = toKey(id);
      if (!key || !typeOf(data)) return false;
      const bytes = new Uint8Array(data);
      await prisma.storedImage.upsert({
        where: { id: key },
        update: { data: bytes },
        create: { id: key, data: bytes },
      });
      return true;
    },
    read: async (id: string) => {
      const key = toKey(id);
      if (!key) return null;
      const image = await prisma.storedImage.findUnique({ where: { id: key } });
      if (!image) return null;
      const data = Buffer.from(image.data);
      const type = typeOf(data);
      return type ? { data, type } : null;
    },
    remove: async (id: string) => {
      const key = toKey(id);
      if (key) await prisma.storedImage.deleteMany({ where: { id: key } });
    },
  };
};

// 先頭のバイトを見て、本当に画像かどうかを確かめる
const typeOf = (data: Buffer): string | null => {
  const text = (start: number, end: number) =>
    data.subarray(start, end).toString("latin1");
  if (text(0, 4) === "RIFF" && text(8, 12) === "WEBP") return "image/webp";
  if (text(1, 4) === "PNG") return "image/png";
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
