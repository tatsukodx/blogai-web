import { cookies } from "next/headers";
import { errorResponse } from "@/lib/apiError";
import { countUp, todayInJapan } from "@/lib/counter";
import { readSocial, type Social } from "@/lib/social";
import { canSee } from "@/lib/secret";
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
  canSee(social, postId, viewerId) &&
  (viewerId === "me" || social.authors[postId] === viewerId);

// ほかの人のシークレット投稿なら、無い記事と同じ返事をして断る
export const denyUnlessCanSee = async (postId: string) =>
  canSee(await readSocial(), postId, await getViewerId())
    ? null
    : errorResponse("投稿記事が見つかりませんでした", 404);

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

const friendDailyStickers = 30; // 友達1人が1日に登録できるステッカーの数

export const denyIfTooManyStickers = async () => {
  const session = await getSession();
  if (!session) return errorResponse("ログインし直してください", 401);
  if (session.role === "owner") return null;
  const count = await countUp(
    `sticker:${session.id}:${todayInJapan()}`,
    24 * 60,
  );
  return count > friendDailyStickers
    ? errorResponse("今日登録できる数を超えました。また明日！", 429)
    : null;
};
