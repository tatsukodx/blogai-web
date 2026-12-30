import type { ReactionView, StickerView } from "@/app/_types/Sticker";
import { toAuthor, type Social } from "@/lib/social";
import { listStickers } from "@/lib/stickers";

// 記事・コメント・DMへのリアクション。ステッカーを1人1つ付けられる
// 「だれが付けたか」は likes に、「どのステッカーか」は人のID → ステッカーのID の形で保存する

export type Choices = Record<string, string>;

const basicId = "love"; // 選んだ記録がないとき (いいねだったころのものも)
// AIがコメントに付けるもの。人とコメントの組み合わせごとに、いつも同じものになる
const commentIds = ["love", "ok", "cheer", "wow", "love"];
const heatedIds = ["surprise", "think", "angry"]; // 言い合いのコメントに付けるもの

const hashOf = (text: string) =>
  [...text].reduce((n, c) => (n * 31 + c.charCodeAt(0)) >>> 0, 7);

// 自分で選んでいないAIの分を、代わりに決める
const pickFor = (key: string, ids: string[]) => ids[hashOf(key) % ids.length];

// 記事では、コメントしたAIたちが選んだものに合わせる (悲しい記事に笑顔が並ばないように)
export const idsForPost = (social: Social, choices: Choices) => {
  const byAi = Object.entries(choices)
    .filter(([id]) => social.users.some((u) => u.id === id))
    .map(([, stickerId]) => stickerId);
  return byAi.length > 0 ? byAi : [basicId];
};
export const idsForComment = (isHeated: boolean | undefined) =>
  isHeated ? heatedIds : commentIds;

// 同じデータから何度も作り直さないように覚えておく
const stickerMaps = new WeakMap<Social, Map<string, StickerView>>();
const stickersOf = (social: Social) => {
  const known = stickerMaps.get(social);
  if (known) return known;
  const map = new Map(
    listStickers(social, "").map(({ id, name, url }) => [
      id,
      { id, name, url },
    ]),
  );
  stickerMaps.set(social, map);
  return map;
};

// 同じステッカーをまとめて、多い順に並べる
export const toReactions = (
  social: Social,
  key: string, // 記事やコメントのID
  likes: string[],
  choices: Choices = {},
  viewerId: string,
  aiIds: string[],
): ReactionView[] => {
  const stickers = stickersOf(social);
  const groups = new Map<string, ReactionView>();
  for (const personId of likes) {
    const isAi = social.users.some((u) => u.id === personId);
    const chosen =
      choices[personId] ?? (isAi ? pickFor(key + personId, aiIds) : basicId);
    // 消されたステッカーは、基本のものにする
    const sticker = stickers.get(chosen) ?? stickers.get(basicId)!;
    const group = groups.get(sticker.id) ?? {
      sticker,
      count: 0,
      names: [],
      isMine: false,
    };
    group.count++;
    if (personId === viewerId) group.isMine = true;
    if (group.names.length < 10) {
      group.names.push(
        toAuthor(social, personId === "me" ? "owner" : personId).name,
      );
    }
    groups.set(sticker.id, group);
  }
  return [...groups.values()].sort((a, b) => b.count - a.count);
};

// DMの吹き出しに付いたもの。2人だけなので、人数ではなく名前で見せる
export const toDmReactions = (
  social: Social,
  { mine, theirs }: { mine?: string; theirs?: string } = {},
  partnerId: string,
  viewerId: string,
): ReactionView[] =>
  toReactions(
    social,
    "",
    [...(theirs ? [partnerId] : []), ...(mine ? [viewerId] : [])],
    {
      ...(theirs && { [partnerId]: theirs }),
      ...(mine && { [viewerId]: mine }),
    },
    viewerId,
    [basicId],
  );

// リアクションを付ける。stickerId が null なら外す
export const react = (
  target: { likes: string[]; choices: Choices },
  personId: string,
  stickerId: string | null,
) => {
  const likes = target.likes.filter((id) => id !== personId);
  const choices = { ...target.choices };
  delete choices[personId];
  if (stickerId === null) return { likes, choices };
  return {
    likes: [...likes, personId],
    choices: { ...choices, [personId]: stickerId },
  };
};

// 送られてきた形を確かめる。形が違えば undefined
export const parseReaction = (body: unknown): string | null | undefined => {
  const { sticker } = (body ?? {}) as { sticker?: unknown };
  return sticker === null || typeof sticker === "string" ? sticker : undefined;
};
