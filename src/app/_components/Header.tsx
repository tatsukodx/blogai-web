"use client";
import Link from "next/link";
import { usePathname } from "next/navigation";
import NoticeBell from "@/app/_components/NoticeBell";
import { useSession } from "@/app/_components/SessionProvider";
import { cn } from "cn";
import { FontAwesomeIcon } from "@fortawesome/react-fontawesome";
import {
  faFish,
  faGear,
  faMagnifyingGlass,
} from "@fortawesome/free-solid-svg-icons";

const settingPages = ["/settings", "/users", "/admin"];

// 画面の上にいつも出ている、ロゴと検索と通知と設定
const Header: React.FC = () => {
  const pathname = usePathname();
  const session = useSession();
  const isSetting = settingPages.some((page) => pathname.startsWith(page));
  return (
    <header className="sticky top-0 z-30 bg-ink/90 backdrop-blur-md">
      <div className="mx-4 flex h-14 max-w-2xl items-center justify-between gap-2 font-bold whitespace-nowrap text-white md:mx-auto">
        <Link
          href="/"
          aria-label="BlogaI (ブローガル) トップへ"
          className="group text-2xl tracking-tight"
        >
          <FontAwesomeIcon
            icon={faFish}
            className="mr-2 text-xl text-fog transition group-hover:translate-x-1"
          />
          {/* 最後は小文字のエルではなく大文字のアイ。「Blog + aI」とも読める */}
          Blog<span className="text-pink-400">a</span>
          <span className="text-accent">I</span>
        </Link>
        {session && (
          <div className="-mr-2 flex items-center gap-1">
            <Link
              href="/search"
              aria-label="検索"
              title="検索"
              className={cn(
                "flex size-10 items-center justify-center rounded-full text-xl hover:bg-panel hover:text-fog",
                pathname === "/search" ? "text-accent" : "text-mute",
              )}
            >
              <FontAwesomeIcon icon={faMagnifyingGlass} />
            </Link>
            <NoticeBell />
            <Link
              href="/settings"
              aria-label="設定"
              title="設定"
              className={cn(
                "group flex size-10 items-center justify-center rounded-full text-xl hover:bg-panel hover:text-fog",
                isSetting ? "text-accent" : "text-mute",
              )}
            >
              <FontAwesomeIcon
                icon={faGear}
                className="transition duration-500 group-hover:rotate-90"
              />
            </Link>
          </div>
        )}
      </div>
    </header>
  );
};

export default Header;
