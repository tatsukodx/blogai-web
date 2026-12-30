import type { StickerItem, StickerView } from "@/app/_types/Sticker";
import { imageFolder } from "@/lib/imageFile";
import { shuffle } from "@/lib/shuffle";
import type { Social } from "@/lib/social";

// コメントやDMに貼るステッカー。最初からあるものと、みんなが登録したもの (GIFも可)
// コメントやDMにはIDだけを保存する

// 最初からあるもの。絵は public/images/stickers にある
const builtIns: [id: string, name: string][] = [
  ["hello", "やあ！"],
  ["ok", "OK！"],
  ["thanks", "ありがとう"],
  ["love", "だいすき"],
  ["laugh", "あはは"],
  ["wow", "すごい！"],
  ["surprise", "えっ！？"],
  ["cheer", "がんばれ！"],
  ["congrats", "おめでとう"],
  ["sorry", "ごめんね"],
  ["cry", "うるうる"],
  ["angry", "ぷんぷん"],
  ["think", "うーん"],
  ["shy", "てれる"],
  ["sleep", "すやすや"],
  ["bye", "またね"],
];

// 登録したものの記録
export type StoredSticker = {
  id: string;
  name: string;
  createdBy: string; // 管理人なら "me"、友達なら "guest:ID"
};

export const stickerFolder = imageFolder("stickers");

// 並べる順。新しく登録したものを先に出す
export const listStickers = (
  social: Social,
  viewerId: string,
): StickerItem[] => [
  ...social.stickers.toReversed().map(({ id, name, createdBy }) => ({
    id,
    name,
    url: `/api/stickers/${id}`,
    canDelete: viewerId === "me" || createdBy === viewerId,
  })),
  ...builtIns.map(([id, name]) => ({
    id,
    name,
    url: `/images/stickers/${id}.svg`,
    canDelete: false,
  })),
];

export const findSticker = (
  social: Social,
  id: string | undefined,
): StickerView | null => {
  const found = id && listStickers(social, "").find((s) => s.id === id);
  return found ? { id: found.id, name: found.name, url: found.url } : null;
};

// 画面に出す形。貼っていなければ undefined、消されたステッカーなら null
export const toStickerView = (social: Social, id: string | undefined) =>
  id ? { sticker: findSticker(social, id) } : {};

const markOf = (social: Social, id: string) =>
  `（ステッカー「${findSticker(social, id)?.name ?? "消されたもの"}」を貼った）`;

// ステッカーも含めて、文章にする (AIに渡すときや通知に出すとき)
export const withStickerText = (
  { text, sticker }: { text: string; sticker?: string },
  social: Social,
) => (sticker ? `${text}${markOf(social, sticker)}` : text);

// ---- AIユーザーが貼るとき ----

const customCount = 16; // 登録されたもののうち、1回に候補として見せる数

// 今回使ってよいステッカーの名前と、名前からIDを引く関数
export const stickerChoices = (social: Social) => {
  const custom = shuffle(social.stickers).slice(0, customCount);
  const names = [
    ...new Set([
      ...builtIns.map(([, name]) => name),
      ...custom.map((s) => s.name),
    ]),
  ];
  const idOf = (name: unknown): string =>
    (typeof name === "string" &&
      (custom.find((s) => s.name === name)?.id ??
        builtIns.find((b) => b[1] === name)?.[0])) ||
    "";
  return { names, idOf };
};

export type StickerOffer = { rules: string[]; idOf: (name: unknown) => string };

// 今回使ってよいステッカーを選び、その説明を作る。毎回貼るとうるさいので、rate の割合だけ
export const offerStickers = (
  social: Social,
  rate: number,
  who: string, // 「1人だけ」など、だれが使うか
): StickerOffer | null => {
  if (Math.random() >= rate) return null;
  const { names, idOf } = stickerChoices(social);
  return {
    rules: [
      `気持ちに合うものがあれば、ステッカー（感情を表す小さな絵）を貼れます。使える名前: ${names.join("、")}`,
      `sticker には、${who}その名前をそのまま入れ、ほかは空の文字にします。文章の気持ちと合わないものや、まじめな話・つらい話のときは貼らないでください。文章の中でステッカーの説明はしません。`,
    ],
    idOf,
  };
};
