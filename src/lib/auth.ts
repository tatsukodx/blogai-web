import { cookies } from "next/headers";
import { errorResponse } from "@/lib/apiError";
import { countUp, todayInJapan } from "@/lib/counter";
import { readSocial, type Social } from "@/lib/social";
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

// 記事を直したり消したりできるか。管理人はどれでも、友達は自分の記事だけ
export const canEditPost = (social: Social, postId: string, viewerId: string) =>
  viewerId === "me" || social.authors[postId] === viewerId;

export const denyUnlessCanEditPost = async (postId: string) =>
  canEditPost(await readSocial(), postId, await getViewerId())
    ? null
    : errorResponse("直したり消したりできるのは、自分の記事だけです", 403);

// AIユーザーも同じ。友達は自分が作ったユーザーだけ
export const canEditUser = (
  user: { createdBy?: string } | undefined,
  viewerId: string,
) => viewerId === "me" || (!!user && user.createdBy === viewerId);

export const denyUnlessCanEditUser = async (userId: string) => {
  const { users } = await readSocial();
  const user = users.find((u) => u.id === userId);
  return canEditUser(user, await getViewerId())
    ? null
    : errorResponse("設定できるのは、自分が作ったユーザーだけです", 403);
};

// 友達が1日にできる回数。管理人には上限がない
const friendDailyLimits = { post: 10, image: 30, ask: 20, dm: 100 };

export const denyIfTooMany = async (kind: keyof typeof friendDailyLimits) => {
  const session = await getSession();
  if (!session) return errorResponse("ログインし直してください", 401);
  if (session.role === "owner") return null;
  const count = await countUp(
    `${kind}:${session.id}:${todayInJapan()}`,
    24 * 60,
  );
  return count > friendDailyLimits[kind]
    ? errorResponse("今日できる回数を超えました。また明日！", 429)
    : null;
};
