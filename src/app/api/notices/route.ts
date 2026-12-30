import { NextResponse } from "next/server";
import type { Notice, NoticeList } from "@/app/_types/Notice";
import { errorResponse } from "@/lib/apiError";
import { getViewerId } from "@/lib/auth";
import { commentSummary } from "@/lib/commentText";
import { isUnread } from "@/lib/dm";
import { prisma } from "@/lib/prisma";
import { canSee } from "@/lib/secret";
import { readSocial, toAuthor, updateSocial } from "@/lib/social";
import { withStickerText } from "@/lib/stickers";

export const dynamic = "force-dynamic";

// [GET] /api/notices 自分への通知 (新しい順)
// ?only=count を付けると、まだ見ていない数だけを返す (ベルのマーク用)
export const GET = async (req: Request) => {
  try {
    const viewerId = await getViewerId();
    const social = await readSocial();
    const readAt = social.noticeReadAt[viewerId] ?? "";
    // 消されたコメントや、あとからシークレットになった記事の通知は出さない
    const list = (social.notices[viewerId] ?? []).filter(
      (n) =>
        canSee(social, n.postId, viewerId) &&
        (!n.commentId ||
          social.comments[n.postId]?.some((c) => c.id === n.commentId)),
    );
    // まだ読んでいないDM。開いている間に届いた返事で鳴らないよう、20秒待つ
    const limit = new Date(Date.now() - 20_000).toISOString();
    const dms = Object.entries(social.chats[viewerId] ?? {}).flatMap(
      ([userId, chat]): Notice[] => {
        const last = chat.messages.at(-1);
        if (!last || !isUnread(chat) || last.createdAt > limit) return [];
        if (!social.users.some((u) => u.id === userId)) return [];
        return [
          {
            id: `dm:${userId}`,
            kind: "dm",
            actors: [toAuthor(social, userId)],
            actorCount: 1,
            postId: "",
            postTitle: "",
            text:
              withStickerText(last, social) ||
              (last.image ? "画像が届きました" : "引用が届きました"),
            createdAt: last.createdAt,
            isNew: last.createdAt > readAt,
          },
        ];
      },
    );
    const newNotices = list.filter((n) => n.createdAt > readAt);
    const newLikes = newNotices.filter((n) => n.kind === "like");
    const newDms = dms.filter((n) => n.isNew).length;
    const summary = {
      unread: newNotices.length + newDms,
      counts: {
        like: newLikes.reduce((sum, n) => sum + n.actorIds.length, 0),
        comment: newNotices.length - newLikes.length,
        dm: newDms,
      },
      unreadDms: dms.length,
    };
    if (new URL(req.url).searchParams.get("only") === "count") {
      return NextResponse.json({
        ...summary,
        notices: [],
      } satisfies NoticeList);
    }

    const posts = await prisma.post.findMany({
      where: { id: { in: [...new Set(list.map((n) => n.postId))] } },
      select: { id: true, title: true },
    });
    const notices = list.flatMap((n): Notice[] => {
      const post = posts.find((p) => p.id === n.postId);
      if (!post) return [];
      const comment = social.comments[n.postId]?.find(
        (c) => c.id === n.commentId,
      );
      return [
        {
          id: n.id,
          kind: n.kind,
          actors: n.actorIds
            .slice(0, 3)
            .map((id) => toAuthor(social, id, comment?.guestName)),
          actorCount: n.actorIds.length,
          postId: n.postId,
          postTitle: post.title,
          commentId: n.commentId,
          isMyComment: n.isMyComment,
          text: comment && commentSummary(comment, social),
          createdAt: n.createdAt,
          isNew: n.createdAt > readAt,
        },
      ];
    });
    const all = [...dms, ...notices].sort((a, b) =>
      b.createdAt.localeCompare(a.createdAt),
    );
    return NextResponse.json({ ...summary, notices: all } satisfies NoticeList);
  } catch (e) {
    console.error(e);
    return errorResponse("通知の取得に失敗しました", 500);
  }
};

// [POST] /api/notices ここまでの通知を「見た」ことにする
export const POST = async () => {
  try {
    const viewerId = await getViewerId();
    await updateSocial((social) => {
      social.noticeReadAt[viewerId] = new Date().toISOString();
    });
    return NextResponse.json({ msg: "通知を既読にしました" });
  } catch (e) {
    console.error(e);
    return errorResponse("通知の更新に失敗しました", 500);
  }
};
