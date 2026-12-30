import {
  faCircleUser,
  faNewspaper,
  faPaperPlane,
} from "@fortawesome/free-solid-svg-icons";
import type { Session } from "@/lib/session";

type TabSession = Pick<Session, "role" | "id">;

// 画面の下に並ぶタブ。左からこの順番
export const tabsOf = ({ role, id }: TabSession) => [
  { href: "/", label: "投稿", icon: faNewspaper },
  { href: "/dm", label: "DM", icon: faPaperPlane },
  {
    href: role === "owner" ? "/about" : `/friends/${id}`,
    label: "マイページ",
    icon: faCircleUser,
  },
];

// 今の画面が、左から何番目のタブか。どのタブでもない画面 (設定など) は -1
export const tabIndexOf = (session: TabSession, pathname: string) => {
  if (pathname.startsWith("/posts/") || pathname === "/shorts") return 0;
  return tabsOf(session).findIndex(
    ({ href }) =>
      pathname === href || (href !== "/" && pathname.startsWith(`${href}/`)),
  );
};
