import type { User } from "@/app/_types/User";
import { activeUsers } from "@/lib/appear";
import { whenText } from "@/lib/calendar";
import { shuffle } from "@/lib/shuffle";
import { commentText } from "@/lib/commentText";
import { threadOf, toWhom } from "@/lib/quotes";
import {
  commenterName,
  isReplyTo,
  type Play,
  type Social,
  type StoredComment,
} from "@/lib/social";

// しりとりやクイズなど、コメント欄で順番に続ける遊び

const maxGap = 60 * 60 * 1000; // 返信ボタンを使わずに続けても、遊びの続きとみなす時間
const maxChain = 60; // AIに見せる、さかのぼったやりとりの数
const maxAround = 8; // そのまわりの会話から見せる数
const maxText = 120; // 1つのコメントから見せる長さ

// この会話でいちばん新しい手。次の人は、必ずここに続ける
export const lastPlay = (
  social: Social,
  postId: string,
  commentId: string,
): StoredComment | undefined =>
  threadOf(social, postId, commentId).findLast((c) => c.play);

// まだだれも続けていない手か。住人の応援が付いただけなら、続けられる
export const isOpenPlay = (
  social: Social,
  postId: string,
  commentId: string,
): boolean => {
  const comments = social.comments[postId] ?? [];
  const isAi = (id: string) => social.users.some((u) => u.id === id);
  return (
    comments.some((c) => c.id === commentId) &&
    !comments.some(
      (c) =>
        c.replyTo === commentId && (c.play || c.endsPlay || !isAi(c.userId)),
    )
  );
};

const minute = 60 * 1000;
const minRest = 5 * minute; // 人間の番を待つ時間。これより早くは続けない
const maxRest = 24 * 60 * minute; // これより前に止まった遊びは続けない
const maxHands = 40; // 住人だけで続ける、1つの遊びの手の数
const maxAlone = 8; // 人間が来ないまま、住人だけで続ける手の数

// 住人どうしで続きを書く遊びを1つ選ぶ。続きを待っている手と、続ける人を返す
export const pickRelay = (
  social: Social,
  now: number,
): { postId: string; commentId: string; users: User[] } | null => {
  const isAi = (id: string) => social.users.some((u) => u.id === id);
  const open = Object.entries(social.comments).flatMap(([postId, list]) => {
    const last = list.findLast((c) => c.play);
    if (!last || !isOpenPlay(social, postId, last.id)) return [];
    const rest = now - Date.parse(last.createdAt);
    if (rest < minRest || rest > maxRest) return [];
    const thread = threadOf(social, postId, last.id);
    const human = thread.findLast((c) => !isAi(c.userId));
    const hands = thread.filter(
      (c) =>
        c.play &&
        (!human ||
          Date.parse(c.createdAt) - Date.parse(human.createdAt) > minRest),
    );
    return hands.length < (human ? maxAlone : maxHands)
      ? [{ postId, last, hasHuman: !!human }]
      : [];
  });
  const chosen = shuffle(open)[0];
  if (!chosen) return null;
  const { postId, last, hasHuman } = chosen;
  const count = 1 + Math.floor(Math.random() * 2) + (hasHuman ? 0 : 1);
  const users: User[] = [];
  for (let i = 0; i < count; i++) {
    const ids = users.map((u) => u.id);
    const user = pickJoiner(social, postId, last, ids);
    if (user) users.push(user);
  }
  return users.length > 0 ? { postId, commentId: last.id, users } : null;
};

// このコメントの相手が、遊びの途中で書いたコメント。遊びの途中でなければ空
export const playParents = (
  social: Social,
  postId: string,
  comment: StoredComment,
): StoredComment[] => {
  const comments = social.comments[postId] ?? [];
  const parents = comments.filter((c) => isReplyTo(comment, c.id));
  if (parents.length > 0) return parents.filter((c) => c.play);
  // 住人は必ず返信先を選ぶので、ここから先は人間のコメントだけ
  if (social.users.some((u) => u.id === comment.userId)) return [];
  // 返信ボタンを押さずに書いたときは、その人が最後に受け取った返事が遊びの途中かを見る
  const before = comments.slice(
    0,
    comments.findIndex((c) => c.id === comment.id),
  );
  const answer = before.findLast((c) =>
    comments.some((o) => o.userId === comment.userId && isReplyTo(c, o.id)),
  );
  if (!answer?.play) return [];
  const last = lastPlay(
    { ...social, comments: { [postId]: before } },
    postId,
    answer.id,
  );
  const gap = Date.parse(comment.createdAt) - Date.parse(answer.createdAt);
  return last && gap < maxGap ? [last] : [];
};

// このコメントまでのやりとり (古い順)。間にほかの人の話が入っても、さかのぼれるようにする
export const talkSoFar = (
  social: Social,
  postId: string,
  comment: StoredComment,
): StoredComment[] => {
  const comments = social.comments[postId] ?? [];
  const parentId =
    comment.replyTo ?? playParents(social, postId, comment)[0]?.id;
  const chain = new Set<string>();
  let current = comments.find((c) => c.id === parentId);
  while (current && chain.size < maxChain && !chain.has(current.id)) {
    chain.add(current.id);
    const before: string | undefined =
      current.replyTo ?? playParents(social, postId, current)[0]?.id;
    current = comments.find((c) => c.id === before);
  }
  if (!parentId || chain.size === 0) return [];
  const around = threadOf(social, postId, parentId)
    .filter((c) => c.id !== comment.id && c.createdAt <= comment.createdAt)
    .slice(-maxAround)
    .map((c) => c.id);
  return comments.filter((c) => chain.has(c.id) || around.includes(c.id));
};

export const talkSoFarLines = (
  social: Social,
  postId: string,
  talk: StoredComment[],
) =>
  talk.map(
    (c) =>
      `- [${whenText(new Date(c.createdAt))}] ${commenterName(social, c)}${toWhom(social, social.comments[postId] ?? [], c)}: ${commentText(c, social).slice(0, maxText)}`,
  );

// 順番に続ける遊びの名前や、誘う言葉
const playWords =
  /しりとり|シリトリ|尻取り|クイズ|なぞなぞ|ナゾナゾ|謎々|山手線ゲーム|古今東西|マジカルバナナ|連想ゲーム|じゃんけん|ジャンケン|数当て|○×ゲーム|第[0-9０-９一二三四五]問/;

// 遊びの話が出ているか。出ていなければ、遊びの指示は渡さず、ふつうの会話として答える
export const mentionsPlay = (texts: string[]) =>
  texts.some((text) => playWords.test(text));

// 途中から加わる人を1人選ぶ。知り合いや、前に遊んでいた人が来やすい
export const pickJoiner = (
  social: Social,
  postId: string,
  last: StoredComment,
  excludedIds: string[],
  from: User[] = activeUsers(social),
): User | undefined => {
  const playerIds = threadOf(social, postId, last.id)
    .filter((c) => c.play)
    .map((c) => c.userId);
  const isFriend = (user: User) =>
    user.relations.some((r) => r.userId === last.userId);
  return from
    .filter((u) => u.id !== last.userId && !excludedIds.includes(u.id))
    .map((user) => ({
      user,
      score:
        Math.random() +
        (playerIds.includes(user.id) ? 0.1 : 0) +
        (isFriend(user) ? 0.4 : 0),
    }))
    .sort((a, b) => b.score - a.score)[0]?.user;
};

// しりとりの決まりを、読みがなで確かめる

const toHiragana = (text: string) =>
  text.replace(/[ァ-ヶ]/g, (c) => String.fromCharCode(c.charCodeAt(0) - 0x60));
export const toReading = (text: string) =>
  toHiragana(text.normalize("NFKC")).replace(/[^ぁ-ゖー]/g, "");
const small = "ぁぃぅぇぉっゃゅょゎ";
const large = "あいうえおつやゆよわ";
// 濁点のあるなしは、どちらでもよいことにする
const plain = (kana: string) =>
  [...kana.normalize("NFD").replace(/[\u3099\u309a]/g, "")]
    .map((c) => (small.includes(c) ? large[small.indexOf(c)] : c))
    .join("");

// 次の言葉の始まりとして使える文字。「しゅ」で終わったら「ゆ」でも「しゅ」でもよい
export const startsAfter = (reading: string): string[] => {
  const word = toReading(reading).replace(/ー+$/, "");
  const last = word.at(-1);
  if (!last) return [];
  return small.includes(last) && word.length > 1
    ? [plain(last), plain(word.slice(-2))]
    : [plain(last)];
};

export const isShiritori = (game: string) =>
  /しりとり|尻取り/.test(toHiragana(game));

// これまでに出た言葉の読みがな
export const usedReadings = (talk: { play?: Play }[]): string[] =>
  [
    ...new Set(
      talk.flatMap(({ play }) =>
        play ? [play.heard ?? "", play.reading].map(toReading) : [],
      ),
    ),
  ].filter(Boolean);

// 前の言葉に正しくつながっているか。まちがっていれば、その理由を返す
export const findMistake = (
  { move, reading }: Pick<Play, "move" | "reading">,
  previous: string,
  used: string[],
): string | null => {
  const word = toReading(reading);
  if (!word) return `「${move}」の読みがなが書かれていません`;
  if (word.endsWith("ん")) return `「${move}」は「ん」で終わっています`;
  if (used.includes(word)) return `「${move}」は、もう出ています`;
  const starts = startsAfter(previous);
  // 前の言葉が分からないときや「ん」で終わったときは、つながりを調べない
  if (starts.length === 0 || starts[0] === "ん") return null;
  return starts.some((start) => plain(word).startsWith(start))
    ? null
    : `「${move}」（${word}）は、前の言葉「${toReading(previous)}」につながっていません`;
};

const fieldRules = [
  "- game には遊びの名前を入れます。遊びでなければ空にします。",
  "- heard には、しりとりのとき、続ける元になった、相手や記事の言葉の読みを、ひらがなだけで書きます。ほかのときは空にします。",
  "- turn には、遊びの途中のときだけ、前の人の手、次の手の条件、もう出た手を、本文より先に短く整理します。遊びでなければ空にします。",
  "- move には、自分の手（しりとりなら言葉、クイズなら答えや問題）だけを、reading にはその読みをひらがなだけで書きます。text の中にも、move と同じものを必ず入れます。遊びでなければ空にします。",
  "- しりとりでは、前の言葉の読みの最後の文字で始まる、実在の言葉を1つ出します。「ー」で終わる言葉はその前の文字、小さい「ゃゅょ」は大きい文字として続けます。もう出た言葉と、「ん」で終わる言葉は使えません。",
];

// 新しい記事のコメント欄で、何人かが続けて遊ぶときの決まり
export const relayRules = [
  "- 列は必ず1本にします。1人目だけが記事の言葉に続け（自分から始めるなら、好きな言葉を出し）、次の人は、必ず直前に出た手に続けて、その人の名前を replyTo に入れます。同じ手に2人以上が続けてはいけません。",
  "- 遊ばない人は、答えや続きの言葉を書かず、move と reading を空、isPlay を false にします。",
  ...fieldRules,
];

type Players = {
  names: string[]; // 答える順
  joiners: string[]; // そのうち、途中から加わる人
  watchers: string[]; // 答えずに見ている人
  used: string[];
  facts: string[]; // しりとりの判定や、続ける元の言葉
};

export const playRules = ({
  names,
  joiners,
  watchers,
  used,
  facts,
}: Players) => [
  "しりとり・クイズ・なぞなぞ・山手線ゲームなど、順番に続ける遊びに誘われたときや、その途中のときは、感想や相づちだけで終わらせず、必ず自分の番を実行してください。",
  ...(names.length > 1
    ? [
        `- 答えるのは ${names.join(" → ")} の順です。必ずこの順に書きます。1人目は返事をするコメントの手に続け、2人目からは、直前の人が今書いた手に続けます。同じ手に2人が続けてはいけません。`,
      ]
    : [`- 答えるのは${names[0]}です。返事をするコメントの手に続けます。`]),
  ...(joiners.length > 0
    ? [
        `- ${joiners.join("、")}は、読んでいて加わりたくなり、途中から飛び入りします。その人らしいひとことを添えて、自分の番を実行します。`,
      ]
    : []),
  ...(watchers.length > 0
    ? [
        `- ${watchers.join("、")}は見ている側です。答えや続きの言葉は言わず、応援やツッコミだけをし、move と reading を空、isPlay を false にします。`,
      ]
    : []),
  ...fieldRules,
  ...facts,
  ...(used.length > 0
    ? [`- もう出た言葉（使えません）: ${used.join("、")}`]
    : []),
  "- 相手が自分の手を出さず、応援や感想だけを書いたときは、その前に出ていた手に続けて、遊びを進めてかまいません。そのときの heard には、続ける元の言葉の読みを書きます。",
  "- しりとりの判定が書かれていれば、必ずそれに従います。自分で負けやまちがいを決めないでください。",
  "- 遊びの名前が話に出ただけで、誘われていなければ、ふつうに返事をします。",
  "- isPlay は、遊びがこのあとも続くときだけ true にします。決着がついたときや、相手がやめたり別の話を始めたりしたときは false です。",
];
