import { postImageFolder } from "@/lib/cleanImages";
import { moveImages } from "@/lib/imageFile";
import { prisma } from "@/lib/prisma";
import { readSocial, updateSocial } from "@/lib/social";
import { hasStorage, listFiles } from "@/lib/storage";

// 画像がたまりすぎたら、AIが作った記事の画像を古い順に消す (記事の文章は残る)
// 人がアップロードした画像やアイコン、DMの画像は消さない

const MB = 1024 * 1024;
// 画像全部でここまで。無料枠は、Storage が 1GB、データベースが全体で 500MB
const maxTotal = () => (hasStorage() ? 850 : 250) * MB;
const targetRate = 0.9; // 片づけるときは、上限の9割まで減らす

type Size = { id: string; size: number };

const listSizes = async (): Promise<Size[]> => {
  const inDatabase = await prisma.$queryRaw<Size[]>`
    SELECT "id", octet_length("data") AS "size" FROM "StoredImage"`;
  if (!hasStorage()) return inDatabase;
  const folders = await Promise.all(
    ["images", "avatars", "stills", "stickers"].map(listFiles),
  );
  return [
    ...inDatabase,
    ...folders.flat().map(({ key, size }) => ({ id: key, size })),
  ];
};

export const tidyImages = async (): Promise<void> => {
  try {
    await moveImages();
    const max = maxTotal();
    const sizes = await listSizes();
    let total = sizes.reduce((sum, { size }) => sum + size, 0);
    if (total <= max) return;

    const sizeOf = new Map(sizes.map(({ id, size }) => [id, size]));
    const removed: string[] = [];
    // madeImages は作った順に並んでいる
    for (const url of (await readSocial()).madeImages) {
      if (total <= max * targetRate) break;
      const id = url.split("/").at(-1)!;
      // 先に記事から外す。逆にすると、消えた画像の枠が一瞬見えてしまう
      await prisma.post.updateMany({
        where: { coverImageURL: url },
        data: { coverImageURL: "" },
      });
      await postImageFolder.remove(id);
      total -= sizeOf.get(`images/${id}`) ?? 0;
      removed.push(url);
    }
    if (removed.length === 0) return;
    await updateSocial((social) => {
      for (const url of removed) delete social.imageNotes[url];
      const gone = new Set(removed);
      social.madeImages = social.madeImages.filter((url) => !gone.has(url));
    });
    console.log(`画像の片づけ: 古い画像を${removed.length}枚消しました`);
  } catch (e) {
    console.warn("画像の片づけ:", e instanceof Error ? e.message : e);
  }
};
