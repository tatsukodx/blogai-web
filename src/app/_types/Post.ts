import type { Category } from "./Category";
import type { ReactionView, StickerView } from "./Sticker";
import type { Author, Mention } from "./User";

// 引用された記事 (かコメント) の、枠に出す分だけの情報
export type Quote = {
  id: string;
  title: string;
  excerpt: string;
  author: Author;
  // コメントの引用のときだけ入る。元のコメントが消されていたら null
  comment?: {
    id: string;
    text: string;
    sticker?: StickerView | null;
    author: Author;
  } | null;
  // コメント欄の会話の引用のときだけ入る。消されたコメントは抜ける
  talk?: {
    id: string;
    text: string;
    image?: string;
    sticker?: StickerView | null;
    author: Author;
    toNames: string[]; // 返信先の人の名前
  }[];
};

// 記事に引用されたDM
export type PostDm = {
  members: Author[]; // 1人目が記事を書いた人
  messages: {
    isAuthor: boolean;
    text: string;
    image?: string;
    sticker?: StickerView | null;
  }[];
};

export type Post = {
  id: string;
  title: string;
  content: string;
  createdAt: string;
  categories: Category[];
  excerpt: string; // 本文の書き出し
  quote: Quote | null; // 引用している記事かコメント
  dm: PostDm | null; // 引用しているDM
  coverImageURL: string;
  isCoverMade: boolean; // カバー画像がAIの作ったものか
  author: Author;
  isSecret: boolean; // 書いた本人とAIユーザーだけが見られる記事か
  byGemma: boolean; // 予備の Gemma が書いた記事か
  canEdit: boolean; // 見ている人が、直したり消したりできるか
  mentions: Mention[]; // 本文の中で「@名前」と呼ばれた人
  reactions: ReactionView[];
  commentCount: number;
};

// プロフィールに出す、書いた記事の数ともらったリアクションの数
export type PostStats = { postCount: number; reactionCount: number };
