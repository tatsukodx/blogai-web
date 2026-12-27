import { cookies } from "next/headers";
import { errorResponse } from "@/lib/apiError";
import { readToken, sessionCookie, type Session } from "@/lib/session";

export const getSession = async (): Promise<Session | null> =>
  readToken((await cookies()).get(sessionCookie)?.value);

// 管理人でなければ、断る返事を返す
// 入口 (proxy.ts) でも止めているが、念のため API ごとにも確かめる
export const denyUnlessOwner = async () =>
  (await getSession())?.role === "owner"
    ? null
    : errorResponse("管理人だけが使える機能です", 403);

// いいねやコメントに記録するID。"me" は管理人
export const viewerIdOf = (session: Session | null): string =>
  session?.role === "owner" ? "me" : `guest:${session?.id ?? "unknown"}`;
export const getViewerId = async () => viewerIdOf(await getSession());
