import { pickLateResponders, writeReplies } from "@/lib/aiWriter";
import { addReplies, findPost, joinPlay } from "@/lib/addComments";
import { lastPlay, pickJoiner } from "@/lib/play";
import { threadOf } from "@/lib/quotes";
import { canSee } from "@/lib/secret";
import { readSocial, updateSocial, type Social } from "@/lib/social";

// 人のコメントに、少し時間がたってから届く返事

const minute = 60 * 1000;
const day = 24 * 60 * minute;
const minAge = 5 * minute; // 書いたばかりのコメントには、まだ来ない
const maxAge = 14 * day; // これより古いコメントには、もう来ない
const maxLate = 2; // 1つのコメントに、あとから届く返事の数
const maxComments = 60; // これ以上コメントのある記事には、もう来ない (遊びの途中なら来る)
const retryTime = 3 * minute; // AIの混雑などで書けなかったとき、次に試すまでの時間
const nextInterval = () => (10 + Math.random() * 10) * minute; // 10〜20分に1回
const unansweredAge = 3 * minute; // この時間がたっても返事がなければ、もう一度頼む
const maxUnansweredAge = 6 * 60 * minute;
const firstInterval = () => (1 + Math.random() * 2) * minute;

export type LateTarget = {
  postId: string;
  commentId: string;
  isJoin?: boolean; // 遊びの最後の手。だれかが続けて加わる
  isUnanswered?: boolean; // AIの混雑などで、まだ1つも返事が付いていないもの
};

// 返事をもらえないままになっている、いちばん新しいコメント
const findUnanswered = (
  social: Social,
  viewerId: string,
  userId: string,
  now: number,
): LateTarget | null => {
  const isAi = (id: string) => social.users.some((u) => u.id === id);
  const found = Object.entries(social.comments).flatMap(([postId, list]) =>
    canSee(social, postId, viewerId)
      ? list
          .filter((c) => {
            const age = now - Date.parse(c.createdAt);
            return (
              c.userId === userId &&
              age > unansweredAge &&
              age < maxUnansweredAge &&
              !list.some((o) => o.replyTo === c.id && isAi(o.userId))
            );
          })
          .map(({ id, createdAt }) => ({ postId, commentId: id, createdAt }))
      : [],
  );
  const last = found.sort((a, b) => b.createdAt.localeCompare(a.createdAt))[0];
  return last
    ? { postId: last.postId, commentId: last.commentId, isUnanswered: true }
    : null;
};

// サイトを開いている人のコメントから、返事をもらえるものをくじ引きで選ぶ。まだなら null
export const pickLateTarget = (
  social: Social,
  viewerId: string,
  now: number,
): LateTarget | null => {
  const nextAt = social.nextReplyAt[viewerId];
  if (nextAt === undefined) {
    social.nextReplyAt[viewerId] = now + firstInterval();
    return null;
  }
  const userId = viewerId === "me" ? "owner" : viewerId;
  // 返事のないコメントは、順番を待たずに頼み直す。頼んだばかりなら、少し待つ
  if (now >= nextAt || nextAt - now > retryTime) {
    const unanswered = findUnanswered(social, viewerId, userId, now);
    if (unanswered) {
      social.nextReplyAt[viewerId] = now + retryTime;
      return unanswered;
    }
  }
  if (now < nextAt) return null;
  social.nextReplyAt[viewerId] = now + nextInterval();

  const isAi = (id: string) => social.users.some((u) => u.id === id);
  const targets = Object.entries(social.comments).flatMap(([postId, list]) => {
    if (!canSee(social, postId, viewerId)) return [];
    return list.flatMap((comment) => {
      const at = Date.parse(comment.createdAt);
      if (comment.userId !== userId) return [];
      if (now - at < minAge || now - at > maxAge) return [];
      // 遊びの途中なら、いちばん新しい手に続けて、ほかの人が加わる
      if (list.some((c) => c.replyTo === comment.id && c.play)) {
        const last = lastPlay(social, postId, comment.id);
        const thread = threadOf(social, postId, comment.id);
        const joined = thread.filter(
          (c) => c.play && Date.parse(c.createdAt) - at > minAge,
        ).length;
        const isOpen =
          last &&
          joined < maxLate &&
          now - Date.parse(last.createdAt) > minAge &&
          now - Date.parse(last.createdAt) < day &&
          thread.findLast((c) => c.userId === userId)?.id === comment.id &&
          !list.some((c) => c.replyTo === last.id);
        return isOpen
          ? [{ postId, commentId: last.id, isJoin: true, order: 1 }]
          : [];
      }
      if (list.length >= maxComments) return [];
      const late = list.filter(
        (c) =>
          c.replyTo === comment.id &&
          isAi(c.userId) &&
          Date.parse(c.createdAt) - at > minAge,
      ).length;
      if (late >= maxLate) return [];
      // 新しくて、まだ返事の来ていないものほど選ばれやすい
      const order = Math.random() ** (1 + (now - at) / (2 * day) + late * 2);
      return [{ postId, commentId: comment.id, isJoin: false, order }];
    });
  });
  const chosen = targets.sort((a, b) => b.order - a.order)[0];
  return chosen
    ? {
        postId: chosen.postId,
        commentId: chosen.commentId,
        isJoin: chosen.isJoin,
      }
    : null;
};

export const addLateReply = async (
  viewerId: string,
  { postId, commentId, isJoin, isUnanswered }: LateTarget,
): Promise<void> => {
  try {
    if (isUnanswered) {
      await addReplies(postId, commentId, viewerId);
      await updateSocial((social) => {
        social.nextReplyAt[viewerId] = Date.now() + nextInterval();
      });
      return;
    }
    if (isJoin) {
      const social = await readSocial();
      const last = social.comments[postId]?.find((c) => c.id === commentId);
      const joiner = last && pickJoiner(social, postId, last, []);
      if (joiner) await joinPlay(postId, commentId, [joiner]);
      return;
    }
    const post = await findPost(postId);
    const social = await readSocial();
    const comment = social.comments[postId]?.find((c) => c.id === commentId);
    if (!comment) return;
    const responders = pickLateResponders(social, postId, comment);
    if (responders.length === 0) return;
    const added = await writeReplies(post, comment, responders, social);
    await updateSocial((latest) => {
      const list = latest.comments[postId] ?? [];
      // 書いている間に元のコメントが消されていたら、載せない
      if (list.some((c) => c.id === commentId)) {
        latest.comments[postId] = [...list, ...added];
      }
    });
  } catch (e) {
    console.warn("あとからの返事:", e instanceof Error ? e.message : e);
    await updateSocial((social) => {
      social.nextReplyAt[viewerId] = Date.now() + retryTime;
    }).catch(console.error);
  }
};
