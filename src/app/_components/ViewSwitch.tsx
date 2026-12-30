import Link from "next/link";
import { cn } from "cn";

const views = [
  { key: "list", href: "/", label: "一覧" },
  { key: "shorts", href: "/shorts", label: "ショート" },
] as const;

// 投稿の見かたの切り替え
const ViewSwitch: React.FC<{ current: "list" | "shorts" }> = ({ current }) => (
  <nav
    aria-label="投稿の見かた"
    className="flex rounded-full border border-line bg-panel p-1 text-sm font-bold"
  >
    {views.map(({ key, href, label }) => (
      <Link
        key={key}
        href={href}
        aria-current={key === current ? "page" : undefined}
        className={cn(
          "rounded-full px-4 py-1.5 whitespace-nowrap transition",
          key === current ? "bg-accent text-ink" : "text-mute hover:text-fog",
        )}
      >
        {label}
      </Link>
    ))}
  </nav>
);

export default ViewSwitch;
