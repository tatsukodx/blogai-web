import Link from "next/link";
import Avatar from "@/app/_components/Avatar";
import type { Quote } from "@/app/_types/Post";

// 引用した記事を小さく見せる枠。押すと元の記事へ
const QuoteCard: React.FC<{ quote: Quote }> = ({ quote }) => (
  <Link
    href={`/posts/${quote.id}`}
    aria-label={`引用元: ${quote.title}`}
    className="block rounded-xl border border-line bg-ink/40 px-3 py-2.5 transition hover:border-mute"
  >
    <span className="flex items-center gap-2 text-sm">
      <span className="-my-2 -mr-1 -ml-1 scale-70">
        <Avatar
          icon={quote.author.icon}
          color={quote.author.color}
          image={quote.author.image}
        />
      </span>
      <span className="truncate font-bold">{quote.author.name}</span>
    </span>
    <span className="mt-1 block font-bold break-words">{quote.title}</span>
    <span className="line-clamp-2 text-sm break-words text-mute">
      {quote.excerpt}
    </span>
  </Link>
);

export default QuoteCard;
