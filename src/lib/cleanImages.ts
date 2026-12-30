import { imageFolder } from "@/lib/imageFile";
import { findImages, isUploadedImage } from "@/lib/postImages";
import { prisma } from "@/lib/prisma";
import { readSocial, updateSocial } from "@/lib/social";

// 記事の画像を データベースに保存する
const folder = imageFolder("images");
const stills = imageFolder("stills"); // GIF の1コマ目。AIに見せるときに使う

export const postImageFolder = {
  save: folder.save,
  read: folder.read,
  remove: async (id: string) => {
    await folder.remove(id);
    await stills.remove(id);
  },
};

// GIF と、その静止画を一緒に保存する
export const saveGif = async (id: string, gif: Buffer, still: Buffer) =>
  (await stills.save(id, still)) && (await folder.save(id, gif));

// AIに見せる画像。AIは GIF を読めないので、静止画のほうを渡す
export const readForAi = async (url: string) => {
  const id = url.split("/").at(-1)!;
  const image = await folder.read(id);
  return image?.type === "image/gif" ? stills.read(id) : image;
};

export type PostImages = { content: string; coverImageURL: string };

export const urlsOf = ({ content, coverImageURL }: PostImages) => [
  ...findImages(content),
  ...(isUploadedImage(coverImageURL) ? [coverImageURL] : []),
];

// 変更や削除の前の記事 (かコメント) にあった画像のうち、もうどこでも使っていないものを消す
export const removeUnusedImages = async (before: PostImages) => {
  const { comments, chats, postDms } = await readSocial();
  // コメントやDMで使っている画像
  const inTalk = new Set([
    ...Object.values(comments).flatMap((list) => list.map((c) => c.image)),
    ...Object.values(chats)
      .flatMap((byUser) => Object.values(byUser))
      .flatMap(({ messages }) => messages.map((m) => m.image)),
    ...Object.values(postDms).flatMap((list) => list.map((m) => m.image)),
  ]);
  const removed: string[] = [];
  for (const url of new Set(urlsOf(before))) {
    const used = await prisma.post.count({
      where: { OR: [{ content: { contains: url } }, { coverImageURL: url }] },
    });
    if (used > 0 || inTalk.has(url)) continue;
    await postImageFolder.remove(url.split("/").at(-1)!);
    removed.push(url);
  }
  if (removed.length === 0) return;
  await updateSocial((social) => {
    for (const url of removed) delete social.imageNotes[url];
    social.madeImages = social.madeImages.filter((u) => !removed.includes(u));
  });
};
