"use client";
import Link from "next/link";
import { useSearchParams } from "next/navigation";
import { cn } from "cn";
import { FontAwesomeIcon } from "@fortawesome/react-fontawesome";
import { faChevronLeft } from "@fortawesome/free-solid-svg-icons";
import { subButton } from "@/app/_components/styles";
import type { Post } from "@/app/_types/Post";
import type { Author } from "@/app/_types/User";
import { useApi } from "@/app/_utils/useApi";

const postPattern = /^\/posts\/([0-9a-f-]{36})$/;
const dmPattern = /^\/dm(?:\/([\w-]+))?(?:\?[\w=&-]*)?$/;

// 引用の枠を押して来たときに出す、元の記事やDMへ戻るボタン。ショートから来たときも出す
// どこから来たかは、URL の ?from= に入っている。下へ動かしても、画面の上に残る
const BackToQuote: React.FC = () => {
  const from = useSearchParams().get("from") ?? "";
  // よそのサイトの住所などが入っていても、開かない
  const postId = postPattern.exec(from)?.[1];
  const dmMatch = dmPattern.exec(from);
  const userId = dmMatch?.[1];
  const { data: post } = useApi<Post>(postId ? `/api/posts/${postId}` : null);
  const { data: dm } = useApi<{ user: Author }>(
    userId ? `/api/dm/${userId}` : null,
  );

  let label: string | null = null;
  if (postId) label = post && `「${post.title}」`;
  else if (userId) label = dm && `${dm.user.name}とのDM`;
  else if (dmMatch) label = "DM";
  else if (from === "/shorts") label = "ショート";
  // もとの記事や相手が消されていたら出さない
  if (!label) return null;
  return (
    <div className="sticky top-16 z-20 mb-4 flex">
      <Link
        href={from}
        className={cn(subButton, "max-w-full min-w-0 shadow-lg")}
      >
        <FontAwesomeIcon icon={faChevronLeft} className="mr-2" />
        <span className="truncate">{label}</span>
        <span className="shrink-0">に戻る</span>
      </Link>
    </div>
  );
};

export default BackToQuote;
