import { NextResponse } from "next/server";
import { userLimits } from "@/app/_types/User";
import { errorResponse, readJson } from "@/lib/apiError";
import { denyUnlessCanSee, getSession, viewerIdOf } from "@/lib/auth";
import { ensureGuest } from "@/lib/guests";
import { isUploadedImage } from "@/lib/postImages";
import { prisma } from "@/lib/prisma";
import { excerptOf } from "@/lib/quotes";
import { isSecret } from "@/lib/secret";
import { readSocial, toAuthor, toComments, updateSocial } from "@/lib/social";
import { findSticker } from "@/lib/stickers";

const maxAlsoTo = 8; // まとめて返信できる人数 (1人目を除く)

type Context = { params: Promise<{ id: string }> };

// [POST] /api/posts/[id]/comments 見ている人 (管理人か友達) のコメントを書き込む
export const POST = async (req: Request, { params }: Context) => {
  const { id } = await params;
  const denied = await denyUnlessCanSee(id);
  if (denied) return denied;
  const body = (await readJson(req)) as {
    text?: unknown;
    sticker?: unknown;
    image?: unknown;
    quoteId?: unknown;
    replyTo?: unknown;
    alsoTo?: unknown;
  } | null;
  const text = typeof body?.text === "string" ? body.text.trim() : "";
  const sticker = typeof body?.sticker === "string" ? body.sticker : undefined;
  const image = typeof body?.image === "string" ? body.image : undefined;
  const quoteId = typeof body?.quoteId === "string" ? body.quoteId : undefined;
  const replyTo = typeof body?.replyTo === "string" ? body.replyTo : undefined;
  // 何人かにまとめて返信するときの、2人目から
  const alsoTo = (Array.isArray(body?.alsoTo) ? body.alsoTo : [])
    .filter((v): v is string => typeof v === "string" && v !== replyTo)
    .slice(0, maxAlsoTo);
  if (
    (!text && !sticker && !image && !quoteId) ||
    text.length > userLimits.comment
  ) {
    return errorResponse(
      `コメントは1文字以上${userLimits.comment}文字以内で入力してください。`,
      400,
    );
  }
  if (image !== undefined && !isUploadedImage(image)) {
    return errorResponse("画像の指定が正しくありません", 400);
  }
  const session = await getSession();
  if (!session) return errorResponse("ログインし直してください", 401);
  const viewerId = viewerIdOf(session);
  const isOwner = session.role === "owner";
  try {
    if ((await prisma.post.count({ where: { id } })) === 0) {
      return errorResponse("投稿記事が見つかりませんでした", 404);
    }
    const canQuote = quoteId && !isSecret(await readSocial(), quoteId);
    const quoted = canQuote
      ? await prisma.post.findUnique({
          where: { id: quoteId },
          select: { id: true, title: true, content: true },
        })
      : null;
    if (quoteId && !quoted) {
      return errorResponse("引用する記事が見つかりませんでした", 404);
    }
    const guest = await ensureGuest(session);
    const commentId = crypto.randomUUID();
    const comments = await updateSocial((social) => {
      const list = social.comments[id] ?? [];
      if (replyTo && !list.some((c) => c.id === replyTo)) return null;
      if (sticker && !findSticker(social, sticker)) return "sticker";
      const others = replyTo
        ? [...new Set(alsoTo)].filter((v) => list.some((c) => c.id === v))
        : [];
      social.comments[id] = [
        ...list,
        {
          id: commentId,
          ...(isOwner
            ? { userId: "owner" }
            : { userId: viewerId, guestName: guest?.name ?? session.name }),
          text,
          ...(sticker && { sticker }),
          ...(image && { image }),
          ...(quoted && {
            quote: {
              postId: quoted.id,
              text: `${toAuthor(social, social.authors[quoted.id]).name}の「${quoted.title}」 ${excerptOf(quoted.content)}`,
            },
          }),
          createdAt: new Date().toISOString(),
          likes: [],
          ...(replyTo && { replyTo }),
          ...(others.length > 0 && { alsoTo: others }),
        },
      ];
      return toComments(social, id, viewerId);
    });
    if (comments === "sticker") {
      return errorResponse("そのステッカーは、もう消されています", 404);
    }
    if (!comments) return errorResponse("返信先のコメントがありません", 404);
    return NextResponse.json({ id: commentId, comments });
  } catch (e) {
    console.error(e);
    return errorResponse("コメントの保存に失敗しました", 500);
  }
};
