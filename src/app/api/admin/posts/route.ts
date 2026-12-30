import { after, NextResponse } from "next/server";
import { addFirstComments } from "@/lib/addComments";
import { linksFromContent } from "@/lib/postCategories";
import { prisma } from "@/lib/prisma";
import { getSession, viewerIdOf } from "@/lib/auth";
import { errorResponse, readJson } from "@/lib/apiError";
import { copyDm } from "@/lib/dmQuote";
import { ensureGuest } from "@/lib/guests";
import { addPostMentions, addQuoteNotice } from "@/lib/notices";
import { checkQuote, checkTalk } from "@/lib/quotes";
import {
  readSocial,
  removePostData,
  setSecret,
  updateSocial,
} from "@/lib/social";
import { parsePostInput, validatePost } from "@/lib/validators";

// [POST] /api/admin/posts 投稿記事の新規作成
export const POST = async (req: Request) => {
  const body = await readJson(req);
  const input = parsePostInput(body);
  const { quoteId, quoteCommentId, quoteTalkIds, dm, isSecret } = (body ??
    {}) as {
    quoteTalkIds?: unknown; // 引用する会話の、コメントのID
    isSecret?: unknown;
    quoteId?: unknown;
    quoteCommentId?: unknown;
    dm?: { userId?: unknown; messageIds?: unknown }; // 載せる自分のDM
  };
  if (!input) return errorResponse("リクエストの形式が正しくありません", 400);
  const message = Object.values(validatePost(input))[0];
  if (message) return errorResponse(message, 400);

  const session = await getSession();
  if (!session) return errorResponse("ログインし直してください", 401);

  try {
    const quote =
      quoteId === undefined
        ? null
        : quoteTalkIds === undefined
          ? await checkQuote(
              await readSocial(),
              quoteId,
              quoteCommentId,
              viewerIdOf(session),
              false,
            )
          : await checkTalk(
              await readSocial(),
              quoteId,
              quoteTalkIds,
              viewerIdOf(session),
            );
    if (quoteId !== undefined && !quote) {
      return errorResponse("引用するものが見つかりません", 404);
    }
    const copied =
      dm === undefined
        ? null
        : copyDm(await readSocial(), viewerIdOf(session), dm);
    if (dm !== undefined && !copied) {
      return errorResponse("載せるDMが見つかりません", 404);
    }
    const links = await linksFromContent(input.content);
    const isOwner = session.role === "owner";
    const viewerId = viewerIdOf(session);
    const id = crypto.randomUUID();
    // 記事ができた瞬間から隠れているように、先に印を付けておく
    if (isSecret === true) {
      await updateSocial((social) => {
        if (!isOwner) social.authors[id] = viewerId;
        setSecret(social, id, true);
      });
    }
    const post = await prisma.post.create({
      data: {
        id,
        ...input,
        categories: {
          create: links,
        },
      },
    });
    try {
      await ensureGuest(session);
      await updateSocial((social) => {
        if (!isOwner) social.authors[post.id] = viewerId;
        if (quote) {
          social.quotes[post.id] = quote.postId;
          if (quote.commentId) {
            social.quotedComments[post.id] = quote.commentId;
          }
          if (quote.talkIds) social.quotedTalks[post.id] = quote.talkIds;
          addQuoteNotice(social, post.id);
        }
        if (copied) {
          social.postDms[post.id] = copied;
          social.postDmPartners[post.id] = String(dm!.userId);
        }
        addPostMentions(social, post.id, input.content);
      });
    } catch (e) {
      // 書いた人を記録できなければ、管理人の記事に見えてしまうので取り消す
      await prisma.post.delete({ where: { id: post.id } });
      await removePostData(post.id).catch(console.error);
      throw e;
    }
    after(() => addFirstComments(post.id)); // 返事をしたあとに、裏で行う
    return NextResponse.json(post);
  } catch (e) {
    console.error(e);
    return errorResponse("投稿記事の作成に失敗しました", 500);
  }
};
