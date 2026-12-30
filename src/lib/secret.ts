import type { Social } from "@/lib/social";

// シークレット投稿。人間では、書いた本人だけが見られる (管理人も、友達の分は見られない)
// AIユーザーは読んでコメントするが、ほかの記事やDMで話題にはしない
// viewerId は見ている人のID (管理人なら "me")

export const isSecret = (social: Social, postId: string) =>
  social.secretPosts.includes(postId);

export const canSee = (social: Social, postId: string, viewerId: string) =>
  !isSecret(social, postId) ||
  (social.authors[postId] ?? "owner") ===
    (viewerId === "me" ? "owner" : viewerId);

// この人に見せてはいけない記事のID
export const hiddenIds = (social: Social, viewerId: string): string[] =>
  social.secretPosts.filter((postId) => !canSee(social, postId, viewerId));
