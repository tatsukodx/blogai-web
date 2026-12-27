"use client";
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import NoticeBell from "@/app/_components/NoticeBell";
import { useSession } from "@/app/_components/SessionProvider";
import { cn } from "cn";
import { FontAwesomeIcon } from "@fortawesome/react-fontawesome";
import { faFish, faRightFromBracket } from "@fortawesome/free-solid-svg-icons";

const ownerLinks = [
  { href: "/users", label: "ユーザー" },
  { href: "/dm", label: "DM" },
  { href: "/about", label: "自分" },
  { href: "/admin", label: "管理" },
];
const friendLinks = [
  { href: "/users", label: "ユーザー" },
  { href: "/dm", label: "DM" },
  { href: "/about", label: "管理人" },
];

const Header: React.FC = () => {
  const pathname = usePathname();
  const router = useRouter();
  const session = useSession();

  const logout = async () => {
    await fetch("/api/logout", { method: "POST" });
    router.replace("/login");
    router.refresh(); // 画面が覚えているログインの状態を消す
  };

  const links =
    session?.role === "owner"
      ? ownerLinks
      : [...friendLinks, { href: `/friends/${session?.id}`, label: "自分" }];
  return (
    <header className="bg-ink py-2.5">
      <div
        className={cn(
          "mx-4 max-w-2xl md:mx-auto",
          "flex items-center justify-between gap-2",
          "font-bold whitespace-nowrap text-white",
        )}
      >
        <Link
          href="/"
          aria-label="BlogaI (ブローガル) トップへ"
          className="group text-2xl tracking-tight"
        >
          <FontAwesomeIcon
            icon={faFish}
            className="mr-2 text-xl text-fog transition group-hover:translate-x-1 max-[379px]:hidden"
          />
          {/* 最後は小文字のエルではなく大文字のアイ。「Blog + aI」とも読める */}
          Blog<span className="text-pink-400">a</span>
          <span className="text-accent">I</span>
        </Link>
        {session && (
          <nav className="flex items-center gap-x-2.5 text-sm max-[379px]:gap-x-2 max-[379px]:text-[13px] sm:gap-x-5 sm:text-base">
            {links.map(({ href, label }) => (
              <Link
                key={href}
                href={href}
                className={cn(
                  "underline-offset-8 hover:underline",
                  pathname.startsWith(href) &&
                    "underline decoration-accent decoration-2",
                )}
              >
                {label}
              </Link>
            ))}
            <NoticeBell />
            <button
              type="button"
              aria-label="ログアウト"
              title="ログアウト"
              onClick={logout}
              className="cursor-pointer text-mute hover:text-fog"
            >
              <FontAwesomeIcon icon={faRightFromBracket} />
            </button>
          </nav>
        )}
      </div>
    </header>
  );
};

export default Header;
