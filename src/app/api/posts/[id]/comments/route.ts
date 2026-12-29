import { NextResponse } from "next/server";
import { userLimits } from "@/app/_types/User";
import { errorResponse, readJson } from "@/lib/apiError";
import { getSession, viewerIdOf } from "@/lib/auth";
import { countUp, todayInJapan } from "@/lib/counter";
import { ensureGuest } from "@/lib/guests";
import { prisma } from "@/lib/prisma";
import { toComments, updateSocial } from "@/lib/social";
import { findSticker } from "@/lib/stickers";

const maxAlsoTo = 8; // まとめて返信できる人数 (1人目を除く)
const friendDailyComments = 30; // 友達1人が1日に書けるコメントの数

type Context = { params: Promise<{ id: string }> };

// [POST] /api/posts/[id]/comments 見ている人 (管理人か友達) のコメントを書き込む
export const POST = async (req: Request, { params }: Context) => {
  const { id } = await params;
  const body = (await readJson(req)) as {
    text?: unknown;
    sticker?: unknown;
    replyTo?: unknown;
    alsoTo?: unknown;
  } | null;
  const text = typeof body?.text === "string" ? body.text.trim() : "";
  const sticker = typeof body?.sticker === "string" ? body.sticker : undefined;
  const replyTo = typeof body?.replyTo === "string" ? body.replyTo : undefined;
  // 何人かにまとめて返信するときの、2人目から
  const alsoTo = (Array.isArray(body?.alsoTo) ? body.alsoTo : [])
    .filter((v): v is string => typeof v === "string" && v !== replyTo)
    .slice(0, maxAlsoTo);
  if ((!text && !sticker) || text.length > userLimits.comment) {
    return errorResponse(
      `コメントは1文字以上${userLimits.comment}文字以内で入力してください。`,
      400,
    );
  }
  const session = await getSession();
  if (!session) return errorResponse("ログインし直してください", 401);
  const viewerId = viewerIdOf(session);
  const isOwner = session.role === "owner";
  try {
    if (!isOwner) {
      const day = 24 * 60;
      const mine = await countUp(
        `comment:${session.id}:${todayInJapan()}`,
        day,
      );
      if (mine > friendDailyComments) {
        return errorResponse("今日のコメントはここまでです。また明日！", 429);
      }
    }
    if ((await prisma.post.count({ where: { id } })) === 0) {
      return errorResponse("投稿記事が見つかりませんでした", 404);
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
