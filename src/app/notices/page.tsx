"use client";
import { useEffect } from "react";
import Link from "next/link";
import { cn } from "cn";
import { FontAwesomeIcon } from "@fortawesome/react-fontawesome";
import {
  faAt,
  faComment,
  faEnvelope,
  faFaceSmile,
  faQuoteLeft,
  faReply,
  type IconDefinition,
} from "@fortawesome/free-solid-svg-icons";
import Avatar from "@/app/_components/Avatar";
import { ErrorMessage, Loading } from "@/app/_components/Status";
import type { Notice, NoticeKind, NoticeList } from "@/app/_types/Notice";
import { apiFetch } from "@/app/_utils/apiClient";
import TimeAgo from "@/app/_components/TimeAgo";
import { activityEvent, useApi } from "@/app/_utils/useApi";

const looks: Record<NoticeKind, { icon: IconDefinition; color: string }> = {
  mention: { icon: faAt, color: "bg-accent" },
  reply: { icon: faReply, color: "bg-sky-400" },
  comment: { icon: faComment, color: "bg-emerald-400" },
  quote: { icon: faQuoteLeft, color: "bg-violet-400" },
  dm: { icon: faEnvelope, color: "bg-orange-400" },
  like: { icon: faFaceSmile, color: "bg-pink-400" },
};

const messageOf = ({ kind, commentId, isMyComment }: Notice) => {
  if (kind === "mention") return "があなたを呼びました";
  if (kind === "reply") return "があなたに返信しました";
  if (kind === "comment") return "があなたの記事にコメントしました";
  if (kind === "dm") return "からDMが届きました";
  if (kind === "quote") {
    return isMyComment
      ? "があなたのコメントを引用しました"
      : "があなたの記事を引用しました";
  }
  return commentId
    ? "があなたのコメントにリアクションしました"
    : "があなたの記事にリアクションしました";
};

const hrefOf = ({ kind, actors, postId, commentId }: Notice) =>
  kind === "dm"
    ? `/dm/${actors[0].id}`
    : `/posts/${postId}${commentId ? `#comment-${commentId}` : ""}`;

const Page: React.FC = () => {
  const { data, error } = useApi<NoticeList>("/api/notices");

  // 開いたら「見た」ことにする。この画面では、新着の印は残したままにする
  const hasUnread = !!data?.unread;
  useEffect(() => {
    if (!hasUnread) return;
    apiFetch("/api/notices", "POST")
      .then(() => window.dispatchEvent(new Event(activityEvent))) // ベルの数を消す
      .catch(console.warn);
  }, [hasUnread]);

  return (
    <main>
      <h1 className="mb-3 text-2xl font-bold">通知</h1>
      <ErrorMessage message={error} />
      {!data && !error && <Loading />}
      {data?.notices.length === 0 && (
        <p className="text-mute">
          まだ通知はありません。DM・返信・リアクション・コメントや、@で呼ばれたときに届きます。
        </p>
      )}
      <ul className="divide-y divide-line">
        {data?.notices.map((notice) => {
          const { icon, color } = looks[notice.kind];
          const names = notice.actors.map((a) => a.name).join("、");
          const more = notice.actorCount - notice.actors.length;
          return (
            <li key={notice.id}>
              <Link
                href={hrefOf(notice)}
                className={cn(
                  "flex gap-3 rounded-xl px-2 py-3 hover:bg-panel",
                  notice.isNew && "bg-panel",
                )}
              >
                <span className="relative h-fit">
                  <Avatar
                    icon={notice.actors[0].icon}
                    color={notice.actors[0].color}
                    image={notice.actors[0].image}
                  />
                  <span
                    aria-hidden="true"
                    className={cn(
                      "absolute -right-1 -bottom-1 flex size-5 items-center justify-center rounded-full text-[10px] text-ink ring-2 ring-ink",
                      color,
                    )}
                  >
                    <FontAwesomeIcon icon={icon} />
                  </span>
                </span>
                <span className="min-w-0 flex-1">
                  <span className="block break-words">
                    <b>{names}</b>
                    {more > 0 && ` ほか${more}人`}
                    {messageOf(notice)}
                  </span>
                  {notice.text && (
                    <span className="line-clamp-2 text-sm break-words text-mute">
                      {notice.text}
                    </span>
                  )}
                  {notice.postTitle && (
                    <span className="block truncate text-sm text-mute">
                      「{notice.postTitle}」
                    </span>
                  )}
                </span>
                <span className="flex flex-col items-end gap-1.5 text-sm whitespace-nowrap text-mute">
                  <TimeAgo at={notice.createdAt} />
                  {notice.isNew && (
                    <span className="size-2 rounded-full bg-pink-400">
                      <span className="sr-only">新着</span>
                    </span>
                  )}
                </span>
              </Link>
            </li>
          );
        })}
      </ul>
    </main>
  );
};

export default Page;
