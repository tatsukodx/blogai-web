import { imageFolder } from "@/lib/imageFile";
import { findImages, isUploadedImage } from "@/lib/postImages";
import { prisma } from "@/lib/prisma";
import { updateSocial } from "@/lib/social";

// 記事の画像を データベースに保存する
export const postImageFolder = imageFolder("images");

export type PostImages = { content: string; coverImageURL: string };

export const urlsOf = ({ content, coverImageURL }: PostImages) => [
  ...findImages(content),
  ...(isUploadedImage(coverImageURL) ? [coverImageURL] : []),
];

// 変更や削除の前の記事にあった画像のうち、もうどの記事でも使っていないものを消す
export const removeUnusedImages = async (before: PostImages) => {
  const removed: string[] = [];
  for (const url of new Set(urlsOf(before))) {
    const used = await prisma.post.count({
      where: { OR: [{ content: { contains: url } }, { coverImageURL: url }] },
    });
    if (used > 0) continue;
    await postImageFolder.remove(url.split("/").at(-1)!);
    removed.push(url);
  }
  if (removed.length === 0) return;
  await updateSocial((social) => {
    for (const url of removed) delete social.imageNotes[url];
    social.madeImages = social.madeImages.filter((u) => !removed.includes(u));
  });
};
