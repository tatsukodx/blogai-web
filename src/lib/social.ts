import type { Prisma } from "@/generated/prisma/client";
import type { AutoPostResult } from "@/app/_types/AutoPost";
import type { StoredNotice } from "@/app/_types/Notice";
import type { Post } from "@/app/_types/Post";
import type {
  Author,
  Comment,
  Guest,
  Message,
  Profile,
  User,
} from "@/app/_types/User";
import type { TimelyCount } from "@/lib/calendar";
import { defaultUsers } from "@/lib/defaultUsers";
import { findMentions } from "@/lib/mentions";
import { addNotices, topUpLikes, type Quiet } from "@/lib/notices";
import { prisma } from "@/lib/prisma";
import { idsForComment, idsForPost, toReactions } from "@/lib/reactions";
import { isSecret } from "@/lib/secret";
import { toStickerView, type StoredSticker } from "@/lib/stickers";
import { firstWords } from "@/lib/topics";
import { syncRelations } from "@/lib/relations";

// 「書いた人・いいね・コメント」などは、1つの JSON にまとめて AppState に保存する

// 遊びの1手。次の人がつなげたり、同じ言葉を防いだりするために覚えておく
export type Play = {
  game: string; // 遊びの名前
  move: string; // 出した手
  reading: string; // その読みがな
  heard?: string; // 人間の手に続けたときの、その人の言葉の読みがな
};

export type StoredComment = {
  id: string;
  userId: string; // AIユーザーのID、"owner"、または友達の "guest:ID"
  guestName?: string; // 友達が書いたときの名前
  text: string;
  createdAt: string;
  likes: string[]; // リアクションした人のID
  reactions?: Record<string, string>; // 人のID → 選んだステッカーのID
  sticker?: string; // 貼ったステッカーのID
  image?: string; // 付けた画像のURL
  quote?: { postId: string; text: string }; // 引用した記事。text はAIに伝えるための短い文
  replyTo?: string; // 返信先のコメントのID
  alsoTo?: string[]; // 何人かにまとめて返信したときの、2人目からのコメントのID
  isHeated?: boolean; // 言い合いになりそうなコメントなら true
  byGemma?: boolean; // 予備の Gemma が書いたものなら true
  play?: Play; // しりとりやクイズなど、順番に続ける遊びの途中で出した手
  endsPlay?: boolean; // 遊びの途中で、自分の番に続けずに終わらせたなら true
  isFight?: boolean; // 言い合いの続きとして書かれたコメントなら true
};

export type Chat = {
  messages: Message[];
  readAt: string; // ここまで読んだ時刻
};

// AIユーザーどうしのDMの1通
// 人のDMから写したものには、画像やステッカーも付く
export type AiMessage = {
  userId: string;
  text: string;
  image?: string;
  sticker?: string;
};

export type Social = {
  owner: Profile; // 管理人 (自分)
  users: User[];
  authors: Record<string, string>; // 記事ID → 書いた人のID (管理人の記事は入れない)
  guests: Record<string, Guest>; // 友達の "guest:ID" → プロフィール
  notices: Record<string, StoredNotice[]>; // 見る人のID → 通知 (新しい順)
  noticeReadAt: Record<string, string>; // 見る人のID → 最後に通知を見た時刻
  imageNotesVersion: number; // 説明の書き方の版。変わったら、書き直してもらう
  imageNotes: Record<string, string>; // 記事の画像のURL → AIが見て書いた説明
  likes: Record<string, string[]>; // 記事ID → リアクションした人のID
  reactions: Record<string, Record<string, string>>; // 記事ID → 人のID → 選んだステッカーのID
  comments: Record<string, StoredComment[]>; // 記事ID → コメント
  chats: Record<string, Record<string, Chat>>; // 人のID → ユーザーのID → DM
  dmOff: string[]; // 向こうからのDMを受け取らない人のID
  nextDmAt: Record<string, number>; // 人のID → 次に向こうから話しかける時刻
  recentGenres: string[]; // 最近すすめた記事のジャンル
  recentTopics: string[]; // これまでの記事の題材 (消しゴムなど)。新しい順
  topicStock: string[]; // まだ使っていない題材
  quotes: Record<string, string>; // 記事ID → 引用している記事のID
  quotedComments: Record<string, string>; // 記事ID → 引用しているコメントのID
  quotedTalks: Record<string, string[]>; // 記事ID → 引用している会話の、コメントのID
  aiChats: Record<string, AiMessage[]>; // 「ID|ID」→ AIユーザーどうしのDM (続きを書くため)
  postDms: Record<string, AiMessage[]>; // 記事ID → 引用しているDM
  postDmPartners: Record<string, string>; // 記事ID → 人が引用したDMの相手のID
  stickers: StoredSticker[]; // みんなが登録したステッカー (古い順)
  autoPost: boolean;
  postInterval: number; // 自動投稿の間隔 (分)
  nextPostAt: number; // 次に自動投稿をする時刻
  lastAutoPost: AutoPostResult | null; // 最後に自動投稿を試した結果
  nextReplyAt: Record<string, number>; // 人のID → 次に、前のコメントへ返事が来る時刻
  nextPlayAt: number; // 次に、コメント欄の遊びの続きを書く時刻
  nextPastAt: number; // 次に過去の記事へコメントしに行く時刻
  madeImages: string[]; // AIが作った画像のURL
  timely: TimelyCount | null; // 今日、日時にちなんだ記事を何本書いたか
  secretPosts: string[]; // シークレット投稿の記事のID
  gemmaPosts: string[]; // 予備の Gemma が書いた記事のID
};

// 画像の説明の書き方を変えたら、この数を増やす
const currentImageNotes = 2;

const initialSocial = (): Social => ({
  owner: {
    name: "管理人",
    bio: "このブログの水槽を世話しています。プログラミングの勉強の記録も書きます。",
    icon: "owner",
    color: "amber",
    image: null,
  },
  users: defaultUsers,
  authors: {},
  guests: {},
  notices: {},
  noticeReadAt: {},
  imageNotesVersion: currentImageNotes,
  imageNotes: {},
  likes: {},
  reactions: {},
  comments: {},
  chats: {},
  dmOff: [],
  nextDmAt: {},
  recentGenres: [],
  recentTopics: [],
  topicStock: [...firstWords],
  quotes: {},
  quotedComments: {},
  quotedTalks: {},
  aiChats: {},
  postDms: {},
  postDmPartners: {},
  stickers: [],
  autoPost: true,
  postInterval: 5,
  nextPostAt: 0,
  lastAutoPost: null,
  nextReplyAt: {},
  nextPlayAt: 0,
  nextPastAt: 0,
  madeImages: [],
  timely: null,
  secretPosts: [],
  gemmaPosts: [],
});

// 保存してある JSON に、あとから増やした項目を補う
const complete = (
  json: Partial<Social> & { dms?: Record<string, Message[]> },
): Social => {
  // 前の版の DM (dms) は、管理人の分だけだった
  const { dms, ...saved } = json;
  if (dms && !saved.chats) {
    saved.chats = {
      me: Object.fromEntries(
        Object.entries(dms).map(([userId, messages]) => [
          userId,
          { messages, readAt: messages.at(-1)?.createdAt ?? "" },
        ]),
      ),
    };
  }
  const initial = initialSocial();
  const social = {
    ...initial,
    ...saved,
    owner: { ...initial.owner, ...saved.owner },
  };
  social.users = syncRelations(
    social.users.map((u) => ({
      ...u,
      image: u.image ?? null,
      appear: u.appear ?? "normal",
      groups: u.groups ?? [],
      relations: u.relations ?? [],
      bio: u.bio ?? "",
    })),
  );
  if (saved.imageNotesVersion !== currentImageNotes) {
    social.imageNotes = {};
    social.imageNotesVersion = currentImageNotes;
  }
  // 前の版では、友達は名前の文字だけを保存していた
  social.guests = Object.fromEntries(
    Object.entries(social.guests as Record<string, Guest | string>).map(
      ([guestId, guest]) => [
        guestId,
        typeof guest === "string"
          ? {
              name: guest,
              bio: "",
              icon: "unknown",
              color: "slate",
              image: null,
              code: "",
            }
          : guest,
      ],
    ),
  );
  return social;
};

const id = "social";

// 最後に読んだ内容。番号 (version) が同じなら、大きな JSON を読み直さずに済ませる
let cache: { version: number; text: string } | null = null;

const load = async (
  db: Prisma.TransactionClient,
  version: number | undefined,
): Promise<Social> => {
  if (version === undefined) return initialSocial();
  if (cache?.version !== version) {
    const row = await db.appState.findUniqueOrThrow({ where: { id } });
    cache = { version: row.version, text: JSON.stringify(row.value) };
  }
  return complete(JSON.parse(cache.text) as Partial<Social>);
};

export const readSocial = async (): Promise<Social> => {
  const row = await prisma.appState.findUnique({
    where: { id },
    select: { version: true },
  });
  return load(prisma, row?.version);
};

// 同時に書き込んでデータが消えないよう、行に鍵をかけて1つずつ順番に変える
export const updateSocial = async <T>(
  change: (social: Social) => T,
  quiet?: Quiet, // この変更を知らせない人
): Promise<T> => {
  const { result, saved } = await prisma.$transaction(
    async (tx) => {
      const [row] = await tx.$queryRaw<{ version: number }[]>`
        SELECT "version" FROM "AppState" WHERE "id" = ${id} FOR UPDATE`;
      const social = await load(tx, row?.version);
      topUpLikes(social);
      const before = structuredClone(social);
      const result = change(social);
      topUpLikes(social);
      addNotices(before, social, quiet);
      // JSON に変えられない値 (undefined など) を、ここで落とす
      const text = JSON.stringify(social);
      const value = JSON.parse(text) as Prisma.InputJsonValue;
      const { version } = await tx.appState.upsert({
        where: { id },
        update: { value, version: { increment: 1 } },
        create: { id, value },
        select: { version: true },
      });
      return { result, saved: { version, text } };
    },
    { maxWait: 10_000, timeout: 15_000 },
  );
  // 保存できたことが確実になってから覚える
  if (!cache || cache.version < saved.version) cache = saved;
  return result;
};

export const toAuthor = (
  social: Social,
  userId: string | undefined,
  guestName?: string,
): Author => {
  if (!userId || userId === "owner") {
    const { name, icon, color, image } = social.owner;
    return {
      id: "owner",
      name,
      icon,
      color,
      image,
      isAi: false,
    };
  }
  if (userId.startsWith("guest:")) {
    const guest = social.guests[userId];
    return {
      id: guest ? userId : "guest", // "guest" はプロフィールの無い人
      name: guest?.name ?? guestName ?? "友達",
      icon: guest?.icon ?? "unknown",
      color: guest?.color ?? "slate",
      image: guest?.image ?? null,
      isAi: false,
    };
  }
  const user = social.users.find((u) => u.id === userId);
  return user
    ? {
        id: user.id,
        name: user.name,
        icon: user.icon,
        color: user.color,
        image: user.image ?? null,
        isAi: true,
      }
    : {
        id: "unknown",
        name: "退会したユーザー",
        icon: "unknown",
        color: "slate",
        image: null,
        isAi: true,
      };
};

// 「@名前」で呼べる人の一覧
export const mentionable = (social: Social) => [
  ...social.users,
  { id: "owner", name: social.owner.name },
  ...Object.entries(social.guests).map(([id, { name }]) => ({ id, name })),
];

// コメントを書いた人の名前
export const commenterName = (social: Social, comment: StoredComment) =>
  toAuthor(social, comment.userId, comment.guestName).name;

// このコメントを消せるか。管理人はどれでも、友達は自分のものだけ
export const canDelete = (comment: StoredComment, viewerId: string) =>
  viewerId === "me" || comment.userId === viewerId;

// comment が、id のコメントに返信しているか
export const isReplyTo = (comment: StoredComment, id: string) =>
  comment.replyTo === id || !!comment.alsoTo?.includes(id);

// viewerId は見ている人のID (管理人なら "me")
export const toComments = (
  social: Social,
  postId: string,
  viewerId: string,
): Comment[] => {
  const list = social.comments[postId] ?? [];
  return list.map((c) => {
    const parent = list.find((p) => p.id === c.replyTo);
    const targets = [c.replyTo, ...(c.alsoTo ?? [])].flatMap(
      (id) => list.find((p) => p.id === id) ?? [],
    );
    return {
      id: c.id,
      text: c.text,
      ...toStickerView(social, c.sticker),
      ...(c.image && { image: c.image }),
      ...(c.quote && { quotedId: c.quote.postId }),
      mentions: findMentions(c.text, mentionable(social)),
      createdAt: c.createdAt,
      ...(c.byGemma && { byGemma: true }),
      author: toAuthor(social, c.userId, c.guestName),
      reactions: toReactions(
        social,
        c.id,
        c.likes,
        c.reactions,
        viewerId,
        idsForComment(c.isHeated),
      ),
      canDelete: canDelete(c, viewerId),
      replyTo: parent
        ? { id: parent.id, name: commenterName(social, parent) }
        : null,
      toNames: [...new Set(targets.map((t) => commenterName(social, t)))],
    };
  });
};

type BasePost = Omit<
  Post,
  | "author"
  | "mentions"
  | "canEdit"
  | "reactions"
  | "commentCount"
  | "isCoverMade"
  | "byGemma"
  | "isSecret"
>;

// DB の記事に、書いた人・リアクション・コメント数を付け足す
export const withSocial = (
  social: Social,
  post: BasePost,
  viewerId: string,
): Post => {
  const choices = social.reactions[post.id] ?? {};
  return {
    ...post,
    author: toAuthor(social, social.authors[post.id]),
    mentions: findMentions(post.content, mentionable(social)),
    canEdit: viewerId === "me" || social.authors[post.id] === viewerId,
    reactions: toReactions(
      social,
      post.id,
      social.likes[post.id] ?? [],
      choices,
      viewerId,
      idsForPost(social, choices),
    ),
    isSecret: isSecret(social, post.id),
    byGemma: social.gemmaPosts.includes(post.id),
    isCoverMade: social.madeImages.includes(post.coverImageURL),
    commentCount: social.comments[post.id]?.length ?? 0,
  };
};

// コメントに写してある、引用した記事の内容を書きかえる
const hideQuoteText = (social: Social, postId: string, text: string) => {
  for (const comment of Object.values(social.comments).flat()) {
    if (comment.quote?.postId === postId) comment.quote.text = text;
  }
};

// 記事を、シークレットにしたり、みんなに公開したりする
export const setSecret = (social: Social, postId: string, value: boolean) => {
  social.secretPosts = social.secretPosts.filter((id) => id !== postId);
  if (!value) return;
  social.secretPosts.push(postId);
  hideQuoteText(social, postId, "今は見られない記事");
};

export const removePostData = (postId: string) =>
  updateSocial((social) => {
    delete social.authors[postId];
    delete social.likes[postId];
    delete social.reactions[postId];
    delete social.comments[postId];
    delete social.quotes[postId];
    delete social.quotedComments[postId];
    delete social.quotedTalks[postId];
    delete social.postDms[postId];
    delete social.postDmPartners[postId];
    social.secretPosts = social.secretPosts.filter((id) => id !== postId);
    social.gemmaPosts = social.gemmaPosts.filter((id) => id !== postId);
    // 消した記事の中身が、引用したコメントに残らないようにする
    hideQuoteText(social, postId, "消された記事");
    for (const viewerId of Object.keys(social.notices)) {
      social.notices[viewerId] = social.notices[viewerId].filter(
        (n) => n.postId !== postId,
      );
    }
  });
