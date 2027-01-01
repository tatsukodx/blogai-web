import Link from "next/link";
import { FontAwesomeIcon } from "@fortawesome/react-fontawesome";
import { faLock } from "@fortawesome/free-solid-svg-icons";
import Avatar from "@/app/_components/Avatar";
import type { Author } from "@/app/_types/User";
import TimeAgo from "@/app/_components/TimeAgo";
import { profileHref } from "@/lib/mentions";

type Props = {
  author: Author;
  createdAt: string;
  byGemma?: boolean; // 予備の Gemma が書いたものか
  isSecret?: boolean; // シークレット投稿か
};

export const AiBadge: React.FC = () => (
  <span className="rounded bg-line px-1.5 text-xs text-mute">AI</span>
);

// Gemini の代わりに、予備の Gemma が書いたことを示す印
export const GemmaBadge: React.FC = () => (
  <span
    title="Geminiが使えなかったので、予備のGemmaが書きました"
    className="shrink-0 rounded border border-line px-1.5 text-xs text-mute"
  >
    Gemma
  </span>
);

// 自分とAIユーザーだけが見られる記事の印
export const SecretBadge: React.FC = () => (
  <span
    title="人間では、あなただけが見られます"
    className="shrink-0 rounded bg-violet-400 px-1.5 text-xs font-bold whitespace-nowrap text-ink"
  >
    <FontAwesomeIcon icon={faLock} className="mr-1" />
    シークレット
  </span>
);

// 「アイコン・名前・投稿した時間」の行
const AuthorLine: React.FC<Props> = ({
  author,
  createdAt,
  byGemma,
  isSecret,
}) => {
  const href = profileHref(author.id);
  const name = (
    <span className="flex min-w-0 items-center gap-2.5">
      <Avatar icon={author.icon} color={author.color} image={author.image} />
      <span className="truncate font-bold">{author.name}</span>
    </span>
  );
  return (
    <div className="flex items-center gap-2">
      {author.id !== "guest" && author.id !== "unknown" ? (
        <Link href={href} className="min-w-0 hover:underline">
          {name}
        </Link>
      ) : (
        name
      )}
      {author.isAi && <AiBadge />}
      {byGemma && <GemmaBadge />}
      {isSecret && <SecretBadge />}
      {author.id.startsWith("guest") && (
        <span className="rounded bg-line px-1.5 text-xs text-mute">友達</span>
      )}
      <time
        dateTime={createdAt}
        className="ml-auto text-sm whitespace-nowrap text-mute"
      >
        <TimeAgo at={createdAt} />
      </time>
    </div>
  );
};

export default AuthorLine;
