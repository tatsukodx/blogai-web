import type { Author } from "./User";

// mention: @で呼ばれた / reply: 返信された / comment: 記事にコメントが付いた / like: いいねされた
// quote: 記事を引用された
// dm: DMが届いた (保存はせず、まだ読んでいないDMから作る)
export type NoticeKind =
  "mention" | "reply" | "comment" | "like" | "quote" | "dm";

// 保存する形
export type StoredNotice = {
  id: string;
  kind: NoticeKind;
  actorIds: string[]; // した人のID。いいねは何人かをまとめる
  postId: string;
  commentId?: string; // コメントについての通知なら、そのID
  isMyComment?: boolean; // 引用されたのが、記事でなくコメントなら true
  createdAt: string;
};

// API が返す形
export type Notice = {
  id: string;
  kind: NoticeKind;
  actors: Author[]; // 新しい順に3人まで
  actorCount: number;
  postId: string;
  postTitle: string;
  commentId?: string;
  isMyComment?: boolean;
  text?: string; // コメントの内容
  createdAt: string;
  isNew: boolean;
};
// まだ見ていない数。いいねは人数、コメントには返信・引用・@での呼びかけもふくむ
export type NoticeCounts = { like: number; comment: number; dm: number };
export type NoticeList = {
  unread: number;
  counts: NoticeCounts;
  unreadDms: number; // まだ読んでいないDMの相手の数
  notices: Notice[];
};
