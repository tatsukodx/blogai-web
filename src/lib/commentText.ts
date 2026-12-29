import { imageMark } from "@/lib/postImages";
import type { Social, StoredComment } from "@/lib/social";
import { withStickerText } from "@/lib/stickers";

const maxNote = 300; // 画像の説明のうち、AIに渡す長さ

// コメントを、付いているステッカー・画像・引用も含めた文章にする (AIに渡すとき)
export const commentText = (comment: StoredComment, social: Social) => {
  const { image, quote } = comment;
  return [
    withStickerText(comment, social),
    ...(image
      ? [
          `（画像: ${social.imageNotes[image]?.slice(0, maxNote) ?? "中身は不明"}）`,
        ]
      : []),
    ...(quote ? [`（引用した記事: ${quote.text}）`] : []),
  ].join("");
};

// 通知に出す短い文
export const commentSummary = (comment: StoredComment, social: Social) =>
  withStickerText(comment, social) ||
  (comment.image ? "画像を付けました" : "記事を引用しました");

// コメントの画像を、記事の画像と同じようにAIに見てもらうための形
export const asPostImages = (comment: StoredComment) => ({
  content: `${comment.text}\n${comment.image ? imageMark(comment.image) : ""}`,
  coverImageURL: "",
});
