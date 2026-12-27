"use client";
import { createContext, useContext } from "react";
import type { Role } from "@/lib/session";

type ClientSession = { role: Role; name: string } | null;

const SessionContext = createContext<ClientSession>(null);

type Props = { session: ClientSession; children: React.ReactNode };

// 管理人か友達かを、どの部品からも調べられるようにする
// (ボタンを隠すためのもの。操作を止めるのはサーバー側)
export const SessionProvider: React.FC<Props> = ({ session, children }) => (
  <SessionContext value={session}>{children}</SessionContext>
);

export const useSession = () => useContext(SessionContext);
export const useIsOwner = () => useSession()?.role === "owner";
