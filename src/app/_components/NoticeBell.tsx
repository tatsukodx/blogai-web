"use client";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { cn } from "cn";
import { FontAwesomeIcon } from "@fortawesome/react-fontawesome";
import { faBell } from "@fortawesome/free-solid-svg-icons";
import type { NoticeList } from "@/app/_types/Notice";
import { useApi } from "@/app/_utils/useApi";

// ヘッダーのベル。まだ見ていない通知の数を出す
const NoticeBell: React.FC = () => {
  const { data } = useApi<NoticeList>("/api/notices?only=count", true);
  const isOpen = usePathname() === "/notices";
  const unread = isOpen ? 0 : (data?.unread ?? 0);
  return (
    <Link
      href="/notices"
      aria-label={unread > 0 ? `通知（新着${unread}件）` : "通知"}
      title="通知"
      className={cn(
        "relative px-1 hover:text-fog",
        isOpen || unread > 0 ? "text-fog" : "text-mute",
      )}
    >
      <FontAwesomeIcon icon={faBell} />
      {unread > 0 && (
        <span
          key={unread} // 数が変わるたびに、動きをやり直す
          className="absolute -top-2 -right-1.5 min-w-4.5 animate-pop rounded-full bg-pink-400 px-1 text-center text-[11px] leading-4.5 font-bold text-ink"
        >
          {unread > 99 ? "99+" : unread}
        </span>
      )}
    </Link>
  );
};

export default NoticeBell;
