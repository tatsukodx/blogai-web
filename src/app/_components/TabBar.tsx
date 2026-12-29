"use client";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { cn } from "cn";
import { FontAwesomeIcon } from "@fortawesome/react-fontawesome";
import CountBadge from "@/app/_components/CountBadge";
import { useSession } from "@/app/_components/SessionProvider";
import { useUnread } from "@/app/_components/UnreadProvider";
import { tabIndexOf, tabsOf } from "@/app/_utils/tabs";

// 画面の下にいつも出ているタブ (投稿・DM・マイページ)
const TabBar: React.FC = () => {
  const session = useSession();
  const pathname = usePathname();
  const unreadDms = useUnread()?.unreadDms ?? 0;
  // DMの会話の画面では、下に入力欄があるので隠す
  if (!session || pathname.startsWith("/dm/")) return null;

  const tabs = tabsOf(session);
  const current = tabIndexOf(session, pathname);

  // 今いるタブをもう一度押したら、いちばん上に戻る
  const backToTop = (e: React.MouseEvent, href: string) => {
    if (pathname !== href || window.location.search) return;
    e.preventDefault();
    window.scrollTo({ top: 0, behavior: "smooth" });
  };

  return (
    <nav
      aria-label="メインメニュー"
      className="fixed inset-x-0 bottom-0 z-30 border-t border-line bg-ink/90 pb-[env(safe-area-inset-bottom)] backdrop-blur-md"
    >
      <div className="relative mx-auto grid h-16 max-w-2xl grid-cols-3">
        {/* 今いるタブを示す光。選んだタブまで、横にすべって動く */}
        <span
          aria-hidden="true"
          style={{ transform: `translateX(${Math.max(current, 0) * 100}%)` }}
          className={cn(
            "pointer-events-none absolute inset-y-0 left-0 flex w-1/3 justify-center pt-1.5 transition duration-400 ease-spring",
            current < 0 && "opacity-0",
          )}
        >
          <span className="h-8 w-16 rounded-full bg-accent" />
        </span>
        {tabs.map(({ href, label, icon }, i) => {
          const isCurrent = i === current;
          const count = href === "/dm" ? unreadDms : 0;
          return (
            <Link
              key={href}
              href={href}
              aria-current={isCurrent ? "page" : undefined}
              aria-label={count > 0 ? `${label}（未読${count}件）` : label}
              onClick={(e) => backToTop(e, href)}
              className={cn(
                "relative flex flex-col items-center pt-1.5 text-xs font-bold transition-colors duration-300 active:scale-95",
                isCurrent ? "text-fog" : "text-mute hover:text-fog",
              )}
            >
              <span
                className={cn(
                  "relative flex h-8 w-16 items-center justify-center text-lg transition-colors duration-300",
                  isCurrent && "text-ink",
                )}
              >
                <FontAwesomeIcon
                  key={String(isCurrent)} // 選ばれるたびに、動きをやり直す
                  icon={icon}
                  className={cn(isCurrent && "animate-hop")}
                />
                <CountBadge count={count} className="-top-0.5 right-1.5" />
              </span>
              <span className="mt-0.5">{label}</span>
            </Link>
          );
        })}
      </div>
    </nav>
  );
};

export default TabBar;
