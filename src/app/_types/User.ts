import type { Quote } from "./Post";
import type { ReactionView, StickerView } from "./Sticker";
// ブログに記事やコメントを書く「AIユーザー」
export const userIcons = [
  "seedling",
  "hammer",
  "cat",
  "pen",
  "moon",
  "flask",
  "bolt",
  "mug",
  "dog",
  "music",
  "palette",
  "gamepad",
  "book",
  "utensils",
  "star",
  "ghost",
] as const;
export type UserIcon = (typeof userIcons)[number];

// 色の名前と、カバー画像に使うカラーコード
export const userColors = {
  emerald: "34d399",
  orange: "fb923c",
  amber: "fcd34d",
  slate: "94a3b8",
  sky: "38bdf8",
  indigo: "818cf8",
  pink: "f472b6",
  stone: "d6d3d1",
} as const;
export type UserColor = keyof typeof userColors;

// ほかのユーザーとの関係。userId が "owner" なら管理人、"guest:ID" なら友達との関係
export type Relation = {
  userId: string;
  label: string; // 「友達」「学校の同じ部」など
  mutual?: boolean; // false なら片方だけの関係 (相手には付けない)
  auto?: boolean; // 相手の設定から自動で付いた関係なら true
};

// 登場のしかた。normal 以外の人は、自分からは投稿もコメントもしない
export const appearances = {
  normal: "ふつう（自分から投稿やコメントをする）",
  called: "@で呼ばれたときだけ現れる",
  fight: "言い合いの中で@で呼ばれたときだけ現れる",
} as const;
export type Appearance = keyof typeof appearances;

export type UserInput = {
  name: string;
  style: string; // 性格と口調
  topic: string; // 好きなもの (空でもよい)。何を書くかは本人が決める
  appear: Appearance;
  groups: string[]; // 所属。同じ名前を付けた人どうしが仲間になる
  relations: Relation[];
  bio: string; // プロフィールに出す自己紹介。空なら本人 (AI) が書く
  icon: UserIcon;
  color: UserColor;
  // アイコン画像。無ければ null。新しく選んだ画像は data: で始まる文字列で送る
  image: string | null;
};

// 編集画面から、ほかのユーザーの所属も一緒に変えるときの1人分
export type GroupChange = { userId: string; groups: string[] };
// 追加や編集のときに API へ送る形
export type UserRequest = UserInput & { others: GroupChange[] };

export type User = UserInput & {
  id: string;
  createdBy?: string; // 作った友達の "guest:ID"。管理人が作ったなら無い
};
// API が返す形。だれが作ったかのIDは見せない
export type UserWithCount = Omit<User, "createdBy"> & {
  postCount: number;
  canEdit: boolean; // 見ている人が設定を変えられるか
};

// 記事やコメントの横に出す、書いた人の情報
export type Author = {
  id: string;
  name: string;
  icon: UserIcon | "owner" | "unknown";
  color: UserColor;
  image: string | null;
  isAi: boolean;
};

// 文章の中で「@名前」と呼ばれた人
export type Mention = { id: string; name: string };

export type Comment = {
  id: string;
  text: string; // ステッカーだけなら空
  sticker?: StickerView | null; // 貼ったステッカー。消されていたら null
  image?: string; // 付けた画像のURL
  quotedId?: string; // 引用した記事のID
  mentions: Mention[];
  createdAt: string;
  author: Author;
  byGemma?: boolean; // 予備の Gemma が書いたものなら true
  reactions: ReactionView[];
  canDelete: boolean; // 見ている人が消せるか
  replyTo: { id: string; name: string } | null; // どのコメントへの返信か
  toNames: string[]; // 返信先の人の名前 (何人かにまとめて返信できる)
};

// 引用するもの。commentId があればコメント1つ、talkIds があればコメント欄の会話、なければ記事
export type QuoteRef = {
  postId: string;
  commentId?: string;
  talkIds?: string[];
};

// DM の1つの吹き出し
export type Message = {
  id: string;
  isMine: boolean; // 自分が送ったものなら true
  text: string; // 画像だけなら空
  image?: string; // 画像のURL
  sticker?: string; // 貼ったステッカーのID
  note?: string; // 画像の内容のメモ (AIがあとで思い出すため)
  quote?: QuoteRef; // 引用した記事やコメント
  byGemma?: boolean; // 予備の Gemma が書いたものなら true
  isFirst?: boolean; // 向こうから話しかけてきたものなら true
  reactions?: { mine?: string; theirs?: string }; // 自分と相手が付けたステッカーのID
  createdAt: string;
};

// DM の一覧の1行
// 画面に出すときの形。quote は中身入りで、元の記事が消されていたら null
export type MessageView = Omit<Message, "quote" | "sticker" | "reactions"> & {
  quote?: Quote | null;
  sticker?: StickerView | null;
  mentions?: Mention[]; // 文の中で@で呼ばれている人
  reactions?: ReactionView[];
};

export type Conversation = {
  user: Author;
  last: Message | null;
  isUnread: boolean;
};
export type DmList = {
  canReceive: boolean; // 向こうからのDMを受け取るか
  conversations: Conversation[];
};

export const talkQuoteLimit = 10; // 記事に載せられる、会話のコメントの数
export const dmQuoteLimit = 10; // 記事に載せられるDMの吹き出しの数

export const userLimits = {
  name: 20,
  style: 600,
  topic: 100,
  bio: 300,
  message: 500, // DM の1通
  comment: 300, // 自分が書くコメント
  groups: 3, // 1人が入れる所属の数
  group: 20,
  relations: 40,
  relation: 60,
  hint: 200, // 「説明を作ってもらう」への指示
};

// 管理人 (自分) のプロフィール
export type Profile = {
  name: string;
  bio: string;
  icon: UserIcon | "owner"; // "owner" は最初から付いている画像
  color: UserColor;
  image: string | null;
};
// 友達のプロフィール。code は、別の端末で続きから使うためのコード
export type Guest = {
  name: string;
  bio: string;
  icon: UserIcon | "unknown";
  color: UserColor;
  image: string | null;
  code: string;
};
// API が返す形。code は本人と管理人にだけ見せる
export type GuestProfile = Omit<Guest, "code"> & {
  id: string;
  code?: string;
  canEdit: boolean;
};
export const profileLimits = { name: 20, bio: 200 };
export const guestNameLimit = 15; // 友達の名前
