import { after, NextResponse } from "next/server";
import { addCalledComments } from "@/lib/addComments";
import { removeUnusedImages } from "@/lib/cleanImages";
import { asPostImages } from "@/lib/commentText";
import { removeDmImages } from "@/lib/dm";
import {
  categoryIdsOf,
  linksFromContent,
  removeUnusedCategories,
} from "@/lib/postCategories";
import { prisma } from "@/lib/prisma";
import { denyUnlessCanEditPost } from "@/lib/auth";
import { errorResponse, hasPrismaCode, readJson } from "@/lib/apiError";
import { addPostMentions } from "@/lib/notices";
import { isSecret as isHidden } from "@/lib/secret";
import {
  readSocial,
  removePostData,
  setSecret,
  updateSocial,
} from "@/lib/social";
import { parsePostInput, validatePost } from "@/lib/validators";

type Context = { params: Promise<{ id: string }> };

// [PUT] /api/admin/posts/[id] 投稿記事の変更
export const PUT = async (req: Request, { params }: Context) => {
  const { id } = await params;
  const denied = await denyUnlessCanEditPost(id);
  if (denied) return denied;
  const body = await readJson(req);
  const input = parsePostInput(body);
  const { isSecret } = (body ?? {}) as { isSecret?: unknown };
  if (!input) return errorResponse("リクエストの形式が正しくありません", 400);
  const message = Object.values(validatePost(input))[0];
  if (message) return errorResponse(message, 400);

  try {
    const before = await prisma.post.findUnique({ where: { id } });
    if (!before) return errorResponse("投稿記事が見つかりませんでした", 404);
    // 隠すときは先に、公開するときは書きかえたあとに切り替える
    if (isSecret === true) {
      await updateSocial((social) => setSecret(social, id, true));
    }
    const links = await linksFromContent(input.content);
    const oldCategories = isHidden(await readSocial(), id)
      ? await categoryIdsOf(id)
      : [];
    // カテゴリの紐づけは「全部外してから付け直す」
    const post = await prisma.post.update({
      where: { id },
      data: {
        ...input,
        categories: {
          deleteMany: {},
          create: links,
        },
      },
    });
    await removeUnusedCategories(oldCategories);
    await removeUnusedImages(before);
    await updateSocial((social) => {
      if (isSecret === false) setSecret(social, id, false);
      addPostMentions(social, id, input.content);
    });
    after(() => addCalledComments(id));
    return NextResponse.json(post);
  } catch (e) {
    if (hasPrismaCode(e, "P2025")) {
      return errorResponse("投稿記事が見つかりませんでした", 404);
    }
    console.error(e);
    return errorResponse("投稿記事の変更に失敗しました", 500);
  }
};

// [DELETE] /api/admin/posts/[id] 投稿記事の削除
export const DELETE = async (_req: Request, { params }: Context) => {
  const { id } = await params;
  const denied = await denyUnlessCanEditPost(id);
  if (denied) return denied;
  try {
    const social = await readSocial();
    const categories = isHidden(social, id) ? await categoryIdsOf(id) : [];
    const post = await prisma.post.delete({ where: { id } });
    await removeUnusedCategories(categories);
    const comments = social.comments[id] ?? [];
    const dmImages = (social.postDms[id] ?? []).flatMap((m) => m.image ?? []);
    await removePostData(id); // リアクションやコメントも一緒に消す
    // 先にコメントを消しておかないと、「まだ使っている画像」とみなされて残る
    await removeUnusedImages(post);
    for (const comment of comments) {
      if (comment.image) await removeUnusedImages(asPostImages(comment));
    }
    await removeDmImages(dmImages);
    return NextResponse.json({ msg: `「${post.title}」を削除しました。` });
  } catch (e) {
    if (hasPrismaCode(e, "P2025")) {
      return errorResponse("投稿記事が見つかりませんでした", 404);
    }
    console.error(e);
    return errorResponse("投稿記事の削除に失敗しました", 500);
  }
};
