import type { StoredNotice } from "@/app/_types/Notice";
import { findMentions } from "@/lib/mentions";
import { activeUsers } from "@/lib/appear";
import { quotedPersonIds, quoteOf } from "@/lib/quotes";
import { canSee } from "@/lib/secret";
import { isReplyTo, type Social, type StoredComment } from "@/lib/social";

// 通知を受け取るのは人間 (管理人と友達) だけ。AIユーザーには送らない
// 見ている人のID (viewerId) は、管理人なら "me"、友達なら "guest:ID"

const maxPerPerson = 60; // 1人につき残しておく数

const toViewerId = (userId: string): string | null => {
  if (userId === "owner" || userId === "me") return "me";
  return userId.startsWith("guest:") ? userId : null;
};
// いいねの記録では管理人が "me" なので、書いた人のIDにそろえる
const toUserId = (id: string) => (id === "me" ? "owner" : id);

const add = (
  social: Social,
  receiverId: string,
  notice: Omit<StoredNotice, "id" | "createdAt" | "actorIds">,
  actorId: string,
) => {
  const viewerId = toViewerId(receiverId);
  if (!viewerId || toViewerId(actorId) === viewerId) return; // 自分がしたことは知らせない
  if (!canSee(social, notice.postId, viewerId)) return;
  const list = social.notices[viewerId] ?? [];
  const createdAt = new Date().toISOString();

  if (notice.kind === "like") {
    const same = list.filter(
      (n) =>
        n.kind === "like" &&
        n.postId === notice.postId &&
        n.commentId === notice.commentId,
    );
    // いいねを付けたり外したりしても、2回は知らせない
    if (same.some((n) => n.actorIds.includes(actorId))) return;
    // まだ読んでいない「いいね」があれば、そこにまとめる
    const readAt = social.noticeReadAt[viewerId] ?? "";
    const unread = same.find((n) => n.createdAt > readAt);
    if (unread) {
      unread.actorIds = [actorId, ...unread.actorIds];
      unread.createdAt = createdAt;
      social.notices[viewerId] = [unread, ...list.filter((n) => n !== unread)];
      return;
    }
  }
  social.notices[viewerId] = [
    { ...notice, id: crypto.randomUUID(), actorIds: [actorId], createdAt },
    ...list,
  ].slice(0, maxPerPerson);
};

const humansOf = (social: Social) => [
  { id: "owner", name: social.owner.name },
  ...Object.entries(social.guests).map(([id, { name }]) => ({ id, name })),
];

// 今その画面を見ている人。until (時刻) までは、この人には知らせない
export type Quiet = { viewerId: string; until: number };

// 変える前と後を比べて、増えたコメントといいねを知らせる
export const addNotices = (before: Social, after: Social, quiet?: Quiet) => {
  const quietId = quiet && Date.now() < quiet.until ? quiet.viewerId : null;
  const notify = (
    receiverId: string,
    notice: Parameters<typeof add>[2],
    actorId: string,
  ) => {
    if (toViewerId(receiverId) !== quietId)
      add(after, receiverId, notice, actorId);
  };
  for (const [postId, comments] of Object.entries(after.comments)) {
    const old = new Map(
      (before.comments[postId] ?? []).map((c) => [c.id, c.likes]),
    );
    const authorId = after.authors[postId] ?? "owner";
    for (const comment of comments) {
      const oldLikes = old.get(comment.id);
      const target = { postId, commentId: comment.id };
      if (!oldLikes) {
        const mentioned = findMentions(comment.text, humansOf(after));
        const parents = comments.filter((c) => isReplyTo(comment, c.id));
        // 1人に1つだけ。呼ばれた > 返信された > 引用された > 記事に付いた の順
        const receivers = new Map<
          string,
          "mention" | "reply" | "quote" | "comment"
        >([
          [authorId, "comment"],
          ...(comment.quote
            ? [
                [
                  after.authors[comment.quote.postId] ?? "owner",
                  "quote",
                ] as const,
              ]
            : []),
          ...parents.map((c) => [c.userId, "reply"] as const),
          ...mentioned.map((m) => [m.id, "mention"] as const),
        ]);
        for (const [receiverId, kind] of receivers) {
          notify(receiverId, { kind, ...target }, comment.userId);
        }
      }
      for (const id of comment.likes) {
        if (oldLikes?.includes(id)) continue;
        notify(comment.userId, { kind: "like", ...target }, toUserId(id));
      }
    }
  }
  for (const [postId, likes] of Object.entries(after.likes)) {
    const authorId = after.authors[postId] ?? "owner";
    for (const id of likes) {
      if (before.likes[postId]?.includes(id)) continue;
      notify(authorId, { kind: "like", postId }, toUserId(id));
    }
  }
};

// 記事の本文で呼ばれた人に知らせる。本文は別の場所にあるので、保存した直後に呼ぶ
export const addPostMentions = (
  social: Social,
  postId: string,
  content: string,
) => {
  const authorId = social.authors[postId] ?? "owner";
  for (const { id } of findMentions(content, humansOf(social))) {
    const viewerId = toViewerId(id)!;
    // 記事を直したときに、同じ記事で2回は知らせない
    const isDone = social.notices[viewerId]?.some(
      (n) => n.kind === "mention" && n.postId === postId && !n.commentId,
    );
    if (!isDone) add(social, id, { kind: "mention", postId }, authorId);
  }
};

// 記事を引用された人に知らせる。押すと、引用した側の記事が開く
export const addQuoteNotice = (social: Social, postId: string) => {
  const ref = quoteOf(social, postId);
  if (!ref) return;
  const actorId = social.authors[postId] ?? "owner";
  const isMyComment = !!ref.commentId || !!ref.talkIds;
  for (const receiverId of quotedPersonIds(social, ref)) {
    add(
      social,
      receiverId,
      { kind: "quote", postId, ...(isMyComment && { isMyComment }) },
      actorId,
    );
  }
};

// ---- いいねの数をそろえる ----

const unique = (ids: string[]) => [...new Set(ids)];

// いいねした人 (likes) に、反応した人 (reactors) を加える
// 人間は勝手にいいねさせず、その分は、ほかのAIユーザーが付ける
const topUp = (
  social: Social,
  targetId: string,
  likes: string[],
  reactors: string[],
  authorId: string,
): string[] => {
  const others = unique(reactors.map(toUserId)).filter((id) => id !== authorId);
  const isAi = (id: string) => social.users.some((u) => u.id === id);
  const next = unique([...likes, ...others.filter(isAi)]);
  // 足りない分は、ふだんから動いている人が補う
  const aiIds = activeUsers(social)
    .map((u) => u.id)
    .filter((id) => id !== authorId);
  // だれが補うかは、記事やコメントごとに決まった順番にする
  // (毎回変わると、変える前と後を比べられない)
  const start = [...targetId].reduce((n, c) => n + c.charCodeAt(0), 0);
  for (let i = 0; i < aiIds.length && next.length < others.length; i++) {
    const id = aiIds[(start + i) % aiIds.length];
    if (!next.includes(id)) next.push(id);
  }
  return next;
};

// 記事には「コメントした人の数」以上、コメントには「返信した人の数」以上のいいねを付ける
export const topUpLikes = (social: Social) => {
  for (const [postId, comments] of Object.entries(social.comments)) {
    if (comments.length === 0) continue;
    social.likes[postId] = topUp(
      social,
      postId,
      social.likes[postId] ?? [],
      comments.map((c) => c.userId),
      social.authors[postId] ?? "owner",
    );
    const replies = new Map<string, StoredComment[]>();
    for (const c of comments) {
      for (const id of [c.replyTo, ...(c.alsoTo ?? [])]) {
        if (id) replies.set(id, [...(replies.get(id) ?? []), c]);
      }
    }
    for (const comment of comments) {
      const repliers = (replies.get(comment.id) ?? []).map((c) => c.userId);
      if (repliers.length === 0) continue;
      comment.likes = topUp(
        social,
        comment.id,
        comment.likes,
        repliers,
        comment.userId,
      );
    }
  }
};
