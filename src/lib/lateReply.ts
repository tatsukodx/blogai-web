import { pickLateResponders, writeReplies } from "@/lib/aiWriter";
import { findPost } from "@/lib/addComments";
import { canSee } from "@/lib/secret";
import { readSocial, updateSocial, type Social } from "@/lib/social";

// 人のコメントに、少し時間がたってから届く返事

const minute = 60 * 1000;
const day = 24 * 60 * minute;
const minAge = 5 * minute; // 書いたばかりのコメントには、まだ来ない
const maxAge = 14 * day; // これより古いコメントには、もう来ない
const maxLate = 2; // 1つのコメントに、あとから届く返事の数
const maxComments = 60; // これ以上コメントのある記事には、もう来ない
const retryTime = 3 * minute; // AIの混雑などで書けなかったとき、次に試すまでの時間
const nextInterval = () => (10 + Math.random() * 10) * minute; // 10〜20分に1回
const firstInterval = () => (1 + Math.random() * 2) * minute;

export type LateTarget = { postId: string; commentId: string };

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
  if (now < nextAt) return null;
  social.nextReplyAt[viewerId] = now + nextInterval();

  const userId = viewerId === "me" ? "owner" : viewerId;
  const isAi = (id: string) => social.users.some((u) => u.id === id);
  const targets = Object.entries(social.comments).flatMap(([postId, list]) => {
    if (list.length >= maxComments) return [];
    if (!canSee(social, postId, viewerId)) return [];
    return list.flatMap((comment) => {
      const at = Date.parse(comment.createdAt);
      if (comment.userId !== userId) return [];
      if (now - at < minAge || now - at > maxAge) return [];
      const late = list.filter(
        (c) =>
          c.replyTo === comment.id &&
          isAi(c.userId) &&
          Date.parse(c.createdAt) - at > minAge,
      ).length;
      if (late >= maxLate) return [];
      // 新しくて、まだ返事の来ていないものほど選ばれやすい
      const order = Math.random() ** (1 + (now - at) / (2 * day) + late * 2);
      return [{ postId, commentId: comment.id, order }];
    });
  });
  const chosen = targets.sort((a, b) => b.order - a.order)[0];
  return chosen ? { postId: chosen.postId, commentId: chosen.commentId } : null;
};

export const addLateReply = async (
  viewerId: string,
  { postId, commentId }: LateTarget,
): Promise<void> => {
  try {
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
