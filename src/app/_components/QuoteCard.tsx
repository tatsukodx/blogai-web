import Image from "next/image";
import Link from "next/link";
import { cn } from "cn";
import Avatar from "@/app/_components/Avatar";
import StickerImage from "@/app/_components/StickerImage";
import type { Quote } from "@/app/_types/Post";

type Props = {
  quote: Quote;
  isShort?: boolean; // 会話の引用を、最初の3つだけにするか (一覧用)
  from?: string; // 引用している記事やDMの場所。渡すと、飛んだ先に戻るボタンが出る
};

// 引用した会話を、コメント欄のように並べて見せる枠。押すと、その会話の最初の所へ
const TalkCard: React.FC<Props & { talk: NonNullable<Quote["talk"]> }> = ({
  quote,
  talk,
  from,
  isShort,
}) => {
  const comments = isShort ? talk.slice(0, 3) : talk;
  const rest = talk.length - comments.length;
  const query = from ? `?from=${encodeURIComponent(from)}` : "";
  return (
    <Link
      href={`/posts/${quote.id}${query}${talk[0] ? `#comment-${talk[0].id}` : ""}`}
      aria-label={`引用元: 「${quote.title}」のコメント欄の会話`}
      className="block w-full rounded-xl border border-line bg-ink/40 px-3 py-2.5 text-left text-fog transition hover:border-mute"
    >
      {talk.length === 0 && <span>この会話は削除されました</span>}
      <span className="block space-y-2.5">
        {comments.map(({ id, author, text, image, sticker, toNames }) => (
          <span key={id} className="flex gap-1.5">
            <span className="-mt-1 -mr-1 -mb-3 -ml-1 shrink-0 origin-top scale-70">
              <Avatar
                icon={author.icon}
                color={author.color}
                image={author.image}
              />
            </span>
            <span className="min-w-0 flex-1">
              <span className="flex gap-1.5 text-sm">
                <span className="truncate font-bold">{author.name}</span>
                {toNames.length > 0 && (
                  <span className="min-w-0 truncate text-mute">
                    {toNames.join("、")}へ
                  </span>
                )}
              </span>
              {text && (
                <span
                  className={cn(
                    "break-words whitespace-pre-line",
                    isShort ? "line-clamp-2" : "block",
                  )}
                >
                  {text}
                </span>
              )}
              {sticker !== undefined && (
                <StickerImage sticker={sticker} className="size-16" />
              )}
              {image && (
                <Image
                  src={image}
                  alt={`${author.name}が付けた画像`}
                  width={240}
                  height={180}
                  unoptimized
                  className="mt-1 h-auto max-h-36 w-auto max-w-full rounded-lg"
                />
              )}
            </span>
          </span>
        ))}
      </span>
      {rest > 0 && (
        <span className="mt-1.5 block text-sm text-mute">ほか{rest}件</span>
      )}
      <span className="mt-2 block truncate text-sm text-mute">
        {quote.author.name}の記事「{quote.title}」のコメント欄
      </span>
    </Link>
  );
};

// 引用した記事やコメントを小さく見せる枠。押すと元の場所へ
const QuoteCard: React.FC<Props> = ({ quote, from, isShort }) => {
  if (quote.talk) {
    return (
      <TalkCard quote={quote} talk={quote.talk} from={from} isShort={isShort} />
    );
  }
  const { comment } = quote; // 記事の引用なら undefined、消されたコメントなら null
  const author = comment?.author ?? quote.author;
  return (
    <Link
      href={`/posts/${quote.id}${from ? `?from=${encodeURIComponent(from)}` : ""}${comment ? `#comment-${comment.id}` : ""}`}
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
