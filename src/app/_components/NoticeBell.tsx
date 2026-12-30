"use client";
import { useEffect, useState } from "react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { cn } from "cn";
import { FontAwesomeIcon } from "@fortawesome/react-fontawesome";
import {
  faBell,
  faComment,
  faFaceSmile,
  faPaperPlane,
} from "@fortawesome/free-solid-svg-icons";
import CountBadge from "@/app/_components/CountBadge";
import { useUnread } from "@/app/_components/UnreadProvider";
import type { NoticeCounts } from "@/app/_types/Notice";

const showTime = 6000; // ふきだしを出しておく時間 (ミリ秒)

const items = [
  { key: "like", icon: faFaceSmile, label: "リアクション" },
  { key: "comment", icon: faComment, label: "コメント" },
  { key: "dm", icon: faPaperPlane, label: "DM" },
] as const;

// 増えたものがあるか。通知を読んで減っただけなら、ふきだしは出さない
const hasMore = (next: NoticeCounts, old: NoticeCounts | null) =>
  items.some(({ key }) => next[key] > (old?.[key] ?? 0));

// ヘッダーのベル。まだ見ていない通知の数を出し、
// 増えたときは、リアクション・コメント・DMの数を、下のふきだしでしばらく見せる
const NoticeBell: React.FC = () => {
  const data = useUnread();
  const counts = data?.counts ?? null;
  const [seen, setSeen] = useState<NoticeCounts | null>(null); // 前に受け取った数
  const [isShown, setIsShown] = useState(false);
  const [growCount, setGrowCount] = useState(0); // 増えた回数。増えるたびに、出しておく時間を数え直す
  if (counts && counts !== seen) {
    setSeen(counts);
    if (hasMore(counts, seen)) {
      setIsShown(true);
      setGrowCount(growCount + 1);
    }
  }
  useEffect(() => {
    if (!isShown) return;
    const timer = setTimeout(() => setIsShown(false), showTime);
    return () => clearTimeout(timer);
  }, [isShown, growCount]);

  const isOpen = usePathname() === "/notices";
  const unread = isOpen ? 0 : (data?.unread ?? 0);
  const shown = items.filter(({ key }) => counts && counts[key] > 0);
  return (
    <span className="relative">
      <Link
        href="/notices"
        aria-label={unread > 0 ? `通知（新着${unread}件）` : "通知"}
        title="通知"
        className={cn(
          "relative flex size-10 items-center justify-center rounded-full text-xl hover:bg-panel hover:text-fog",
          isOpen || unread > 0 ? "text-fog" : "text-mute",
        )}
      >
        <FontAwesomeIcon icon={faBell} />
        <CountBadge count={unread} className="top-0 right-0" />
      </Link>
      {isShown && unread > 0 && shown.length > 0 && (
        <Link
          href="/notices"
          aria-label={shown
            .map(({ key, label }) => `${label}${counts![key]}件`)
            .join("、")}
          onClick={() => setIsShown(false)}
          className="absolute top-full right-0 mt-1.5 flex animate-bubble-in gap-3.5 rounded-xl bg-alert px-3.5 py-2 text-base font-bold text-white shadow-lg shadow-black/40"
        >
          {/* ベルを指す三角 */}
          <span
            aria-hidden="true"
            className="absolute -top-1 right-3.5 size-3 rotate-45 rounded-xs bg-alert"
          />
          {shown.map(({ key, icon }) => (
            <span key={key} className="flex items-center gap-1.5 tabular-nums">
              <FontAwesomeIcon icon={icon} />
              {counts![key] > 99 ? "99+" : counts![key]}
            </span>
          ))}
        </Link>
      )}
    </span>
  );
};

export default NoticeBell;
