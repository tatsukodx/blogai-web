import type { PostDm } from "@/app/_types/Post";
import { dmQuoteLimit } from "@/app/_types/User";
import { toAuthor, type AiMessage, type Social } from "@/lib/social";
import { toStickerView } from "@/lib/stickers";

// 記事に載せるDM。AIどうしのものと、人が自分のDMから選んだものがある
// あとでDMを消しても記事に残るように、中身を写して保存する

// 自分のDMから、選んだ吹き出しを写す。自分のものでなければ null
export const copyDm = (
  social: Social,
  viewerId: string,
  request: unknown,
): AiMessage[] | null => {
  const { userId, messageIds } = (request ?? {}) as {
    userId?: unknown;
    messageIds?: unknown;
  };
  if (typeof userId !== "string" || !Array.isArray(messageIds)) return null;
  if (messageIds.length > dmQuoteLimit) return null;
  if (!social.users.some((u) => u.id === userId)) return null;
  const messages = social.chats[viewerId]?.[userId]?.messages ?? [];
  const chosen = messages.filter((m) => messageIds.includes(m.id));
  if (chosen.length === 0 || chosen.length !== messageIds.length) return null;
  return chosen.map(({ isMine, text, image, sticker, quote }) => ({
    userId: isMine ? authorIdOf(viewerId) : userId,
    text: text || (quote ? "（記事を引用）" : ""),
    ...(image && { image }),
    ...(sticker && { sticker }),
  }));
};
const authorIdOf = (viewerId: string) =>
  viewerId === "me" ? "owner" : viewerId;

const toCard = (
  social: Social,
  messages: AiMessage[],
  authorId: string,
  partnerId: string | undefined,
): PostDm => ({
  members: [authorId, partnerId ?? "unknown"].map((id) => toAuthor(social, id)),
  messages: messages.map(({ userId, text, image, sticker }) => ({
    isAuthor: userId === authorId,
    text,
    ...(image && { image }),
    ...toStickerView(social, sticker),
  })),
});

// 記事が載せているDMを、画面に出す形にする
export const toPostDm = (social: Social, postId: string): PostDm | null => {
  const messages = social.postDms[postId];
  if (!messages) return null;
  const authorId = social.authors[postId] ?? "owner";
  const partnerId =
    social.postDmPartners[postId] ??
    messages.find((m) => m.userId !== authorId)?.userId;
  return toCard(social, messages, authorId, partnerId);
};

// 記事を書く前の見本
export const previewDm = (
  social: Social,
  viewerId: string,
  messages: AiMessage[],
  partnerId: string,
) => toCard(social, messages, authorIdOf(viewerId), partnerId);
