"use client";
import { createContext, useContext } from "react";
import { useSession } from "@/app/_components/SessionProvider";
import type { NoticeList } from "@/app/_types/Notice";
import { useApi } from "@/app/_utils/useApi";

const UnreadContext = createContext<NoticeList | null>(null);

// まだ見ていない通知の数を、ベルと下のタブで一緒に使う (取りに行くのは1回で済む)
export const UnreadProvider: React.FC<{ children: React.ReactNode }> = ({
  children,
}) => {
  const session = useSession();
  const { data } = useApi<NoticeList>(
    session && "/api/notices?only=count",
    true,
  );
  return <UnreadContext value={session && data}>{children}</UnreadContext>;
};

export const useUnread = () => useContext(UnreadContext);
