import type { User } from "@/app/_types/User";
import type { Social } from "@/lib/social";

// 「登場のしかた」が特別なユーザーを、いつ出してよいか

// ふだんから自分で動くか (自動投稿・いいね・コメント・DM の呼びかけ)
export const isActive = (user: User) => user.appear === "normal";
export const activeUsers = (social: Social) => social.users.filter(isActive);

// この記事のコメント欄で、言い合いが起きているか
export const hasFight = (social: Social, postId: string) =>
  (social.comments[postId] ?? []).some((c) => c.isHeated || c.isFight);

// @で呼ばれたときに来るか
export const comesWhenCalled = (user: User, isFighting: boolean) =>
  user.appear !== "fight" || isFighting;
