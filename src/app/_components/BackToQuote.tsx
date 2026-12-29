"use client";
import Link from "next/link";
import { useSearchParams } from "next/navigation";
import { cn } from "cn";
import { FontAwesomeIcon } from "@fortawesome/react-fontawesome";
import { faChevronLeft } from "@fortawesome/free-solid-svg-icons";
import { subButton } from "@/app/_components/styles";
import type { Post } from "@/app/_types/Post";
import { useApi } from "@/app/_utils/useApi";

// 引用の枠を押して来たときに出す、引用した記事へ戻るボタン
// どの記事から来たかは、URL の ?from= に入っている。下へ動かしても、画面の上に残る
const BackToQuote: React.FC = () => {
  const from = useSearchParams().get("from") ?? "";
  const isPostId = /^[0-9a-f-]{36}$/.test(from);
  const { data: post } = useApi<Post>(isPostId ? `/api/posts/${from}` : null);
  // もとの記事が消されていたら出さない
  if (post?.id !== from) return null;
  return (
    <div className="sticky top-2 z-20 mb-4 flex">
      <Link
        href={`/posts/${from}`}
        className={cn(subButton, "max-w-full min-w-0 shadow-lg")}
      >
        <FontAwesomeIcon icon={faChevronLeft} className="mr-2" />
        <span className="truncate">「{post.title}」</span>
        <span className="shrink-0">に戻る</span>
      </Link>
    </div>
  );
};

export default BackToQuote;
