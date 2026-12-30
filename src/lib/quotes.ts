import type { Quote } from "@/app/_types/Post";
import type { QuoteRef } from "@/app/_types/User";
import { findHashtags, splitLastHashtags } from "@/lib/hashtags";
import { replaceImages } from "@/lib/postImages";
import { prisma } from "@/lib/prisma";
import { commentText } from "@/lib/commentText";
import { canSee, isSecret } from "@/lib/secret";
import { toStickerView } from "@/lib/stickers";
import {
  commenterName,
  toAuthor,
  type Social,
  type StoredComment,
} from "@/lib/social";

// 引用のしくみ。記事か、記事に付いたコメント1つを引用できる
// 保存するのはIDだけで、中身は見せるときに取ってくる (直したり消したりが反映される)

// 本文の書き出し (画像・タグ・最後の # は除く)
export const excerptOf = (content: string, length = 120) => {
  const text = replaceImages(content, () => " ");
  return splitLastHashtags(text, findHashtags(text))
    .replace(/<[^>]*>/g, " ")
    .replace(/\s+/g, " ")
    .trim()
    .slice(0, length);
};

// 記事が引用しているもの。なければ null
export const quoteOf = (social: Social, postId: string): QuoteRef | null => {
  const quotedId = social.quotes[postId];
  if (!quotedId) return null;
  const commentId = social.quotedComments[postId];
  return { postId: quotedId, ...(commentId && { commentId }) };
};

export const findComment = (
  social: Social,
  { postId, commentId }: QuoteRef,
): StoredComment | undefined =>
  commentId
    ? social.comments[postId]?.find((c) => c.id === commentId)
    : undefined;

// 引用された人のID。コメントの引用なら、そのコメントを書いた人
export const quotedPersonId = (
  social: Social,
  ref: QuoteRef,
): string | null => {
  if (ref.commentId) return findComment(social, ref)?.userId ?? null;
  return social.authors[ref.postId] ?? "owner";
};

const refKey = ({ postId, commentId = "" }: QuoteRef) =>
  `${postId}:${commentId}`;
export const isSameQuote = (a: QuoteRef, b: QuoteRef) =>
  refKey(a) === refKey(b);

// 引用の枠に出す中身をまとめて取ってくる。元の記事が消されていたり、見せられなかったりしたら null を返す関数になる
export const loadQuotes = async (
  refs: QuoteRef[],
  social: Social,
  viewerId: string,
) => {
  const ids = [...new Set(refs.map((r) => r.postId))].filter((id) =>
    canSee(social, id, viewerId),
  );
  const posts =
    ids.length > 0
      ? await prisma.post.findMany({
          where: { id: { in: ids } },
          select: { id: true, title: true, content: true },
        })
      : [];
  return (ref: QuoteRef | null | undefined): Quote | null => {
    const post = posts.find((p) => p.id === ref?.postId);
    if (!ref || !post) return null;
    const comment = findComment(social, ref);
    return {
      id: post.id,
      title: post.title,
      excerpt: excerptOf(post.content),
      author: toAuthor(social, social.authors[post.id]),
      ...(ref.commentId && {
        comment: comment
          ? {
              id: comment.id,
              text: comment.text || (comment.image ? "（画像）" : ""),
              ...toStickerView(social, comment.sticker),
              author: toAuthor(social, comment.userId, comment.guestName),
            }
          : null,
      }),
    };
  };
};

// 送られてきた引用が、本当にあるかを確かめる。なければ null
// シークレット投稿は、書いた本人がDMで見せるときだけ引用できる (isForDm)
export const checkQuote = async (
  social: Social,
  postId: unknown,
  commentId: unknown,
  viewerId: string,
  isForDm: boolean,
): Promise<QuoteRef | null> => {
  if (typeof postId !== "string") return null;
  const ref = {
    postId,
    ...(typeof commentId === "string" && commentId && { commentId }),
  };
  if (!canSee(social, postId, viewerId)) return null;
  if (!isForDm && isSecret(social, postId)) return null;
  if (ref.commentId && !findComment(social, ref)) return null;
  return (await prisma.post.count({ where: { id: postId } })) > 0 ? ref : null;
};

// コメントが入っている会話 (いちばん上のコメントと、それに続く返信の全部)
export const threadOf = (
  social: Social,
  postId: string,
  commentId: string,
): StoredComment[] => {
  const comments = social.comments[postId] ?? [];
  const rootIdOf = (comment: StoredComment): string => {
    const parent = comments.find((c) => c.id === comment.replyTo);
    return parent ? rootIdOf(parent) : comment.id;
  };
  const comment = comments.find((c) => c.id === commentId);
  if (!comment) return [];
  const rootId = rootIdOf(comment);
  return comments.filter((c) => rootIdOf(c) === rootId);
};

// 「（A、Bへ）」のような、返信先の書き方。返信でなければ空
export const toWhom = (
  social: Social,
  comments: StoredComment[],
  comment: StoredComment,
) => {
  const names = [comment.replyTo, ...(comment.alsoTo ?? [])].flatMap((id) => {
    const target = comments.find((c) => c.id === id);
    return target ? [commenterName(social, target)] : [];
  });
  return names.length > 0 ? `（${[...new Set(names)].join("、")}へ）` : "";
};

const maxTalkLines = 12;

// 会話を、AIに渡す文章にする。引用したコメントが入るように、そこまでの流れを選ぶ
export const talkLines = (
  social: Social,
  postId: string,
  commentId: string,
): string[] => {
  const thread = threadOf(social, postId, commentId);
  const position = thread.findIndex((c) => c.id === commentId);
  const start = Math.max(
    0,
    Math.min(position - 6, thread.length - maxTalkLines),
  );
  return thread
    .slice(start, start + maxTalkLines)
    .map(
      (c) =>
        `- ${commenterName(social, c)}${toWhom(social, thread, c)}: ${commentText(c, social)}`,
    );
};
