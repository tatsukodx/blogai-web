import type { Category } from "./Category";
import type { Author, Mention } from "./User";

export type Post = {
  id: string;
  title: string;
  content: string;
  createdAt: string;
  categories: Category[];
  coverImageURL: string;
  author: Author;
  canEdit: boolean; // 見ている人が、直したり消したりできるか
  mentions: Mention[]; // 本文の中で「@名前」と呼ばれた人
  likeCount: number;
  liked: boolean; // 自分がいいねしたか
  likedBy: string[]; // いいねしたユーザーの名前
  commentCount: number;
};
