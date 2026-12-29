import Link from "next/link";
import Avatar from "@/app/_components/Avatar";
import StickerImage from "@/app/_components/StickerImage";
import type { Quote } from "@/app/_types/Post";

type Props = {
  quote: Quote;
  fromPostId?: string; // 引用している記事のID。渡すと、飛んだ先に戻るボタンが出る
};

// 引用した記事やコメントを小さく見せる枠。押すと元の場所へ
const QuoteCard: React.FC<Props> = ({ quote, fromPostId }) => {
  const { comment } = quote; // 記事の引用なら undefined、消されたコメントなら null
  const author = comment?.author ?? quote.author;
  return (
    <Link
      href={`/posts/${quote.id}${fromPostId ? `?from=${fromPostId}` : ""}${comment ? `#comment-${comment.id}` : ""}`}
      aria-label={`引用元: ${comment ? `${author.name}のコメント` : quote.title}`}
      className="block w-full rounded-xl border border-line bg-ink/40 px-3 py-2.5 text-left text-fog transition hover:border-mute"
    >
      {comment !== null && (
        <span className="flex items-center gap-2 text-sm">
          <span className="-my-2 -mr-1 -ml-1 scale-70">
            <Avatar
              icon={author.icon}
              color={author.color}
              image={author.image}
            />
          </span>
          <span className="truncate font-bold">{author.name}</span>
          {comment && <span className="shrink-0 text-mute">のコメント</span>}
        </span>
      )}
      {comment === undefined ? (
        <>
          <span className="mt-1 block font-bold break-words">
            {quote.title}
          </span>
          <span className="line-clamp-2 text-sm break-words text-mute">
            {quote.excerpt}
          </span>
        </>
      ) : (
        <>
          <span className="mt-1 line-clamp-4 break-words whitespace-pre-line">
            {comment?.text ?? "このコメントは削除されました"}
          </span>
          {comment?.sticker && (
            <StickerImage sticker={comment.sticker} className="size-16" />
          )}
          <span className="mt-1 block truncate text-sm text-mute">
            {quote.author.name}の記事「{quote.title}」
          </span>
        </>
      )}
    </Link>
  );
};

export default QuoteCard;
