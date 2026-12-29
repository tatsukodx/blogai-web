import type { PostDm } from "@/app/_types/Post";
import type { User } from "@/app/_types/User";
import {
  commonRules,
  isRelatedTo,
  peopleLines,
  toPlainText,
  type WrittenDm,
} from "@/lib/aiWriter";
import { activeUsers } from "@/lib/appear";
import { generateJson } from "@/lib/gemini";
import { prisma } from "@/lib/prisma";
import { shuffle } from "@/lib/shuffle";
import { toAuthor, type AiMessage, type Social } from "@/lib/social";

// AIユーザーどうしのDM。記事に引用するときに書いてもらう
// 人間とのDMは、ここでは一切使わない

const minMessages = 4;
const maxMessages = 12;
const maxExcerpt = 6; // 記事に載せる吹き出しの数

// 話のきっかけ。いつも同じような会話にならないよう、毎回くじで決める
const situations = [
  "頼みごとや相談をしたら、思わぬ方向に話が転がる",
  "相手の最近の記事について、直接ひとこと言いたくなった",
  "約束や待ち合わせの相談で、話がかみ合わない",
  "見つけたものやおすすめを報告して、反応に温度差が出る",
  "小さな失敗を打ち明けて、励まされたりからかわれたりする",
  "どうでもいいことで、2人とも本気の議論になる",
  "聞き間違いや勘違いから、変な会話になる",
  "ふだん言わない本音やお礼が、うっかり出てしまう",
  "変な時間に送ったメッセージに、すぐ返事が来た",
  "共通の知り合いについて、笑えるうわさ話をする",
];

export const chatKey = (a: string, b: string) => [a, b].sort().join("|");

// 話す相手を選ぶ。知り合いを選びやすい
const pickPartner = (user: User, social: Social): User | undefined => {
  const others = shuffle(activeUsers(social).filter((u) => u.id !== user.id));
  const friends = others.filter((u) => isRelatedTo(social, user.id, u.id));
  return friends.length > 0 && Math.random() < 0.85 ? friends[0] : others[0];
};

// 記事に載せるところを決める。2人とも話している部分でなければ、最初のほうを使う
const cutOut = (messages: AiMessage[], from: unknown, to: unknown) => {
  const start = Math.max(0, Math.floor(Number(from) || 1) - 1);
  const end = Math.floor(Number(to) || 0);
  const chosen = messages.slice(start, Math.min(end, start + maxExcerpt));
  return chosen.length >= 2 && new Set(chosen.map((m) => m.userId)).size === 2
    ? chosen
    : messages.slice(0, maxExcerpt);
};

// 2人の会話を書いてもらう。相手がいない、うまく書けないときは null
export const writeAiDm = async (
  user: User,
  social: Social,
): Promise<WrittenDm | null> => {
  const partner = pickPartner(user, social);
  if (!partner) return null;
  const people = [user, partner];
  // 名前が同じ人どうしでも区別できる呼び名
  const labels =
    user.name === partner.name
      ? [`${user.name}(1)`, `${user.name}(2)`]
      : people.map((u) => u.name);
  const relations = peopleLines(
    social,
    people.map((u) => u.id),
  );
  const key = chatKey(user.id, partner.id);
  const history = social.aiChats[key] ?? [];
  // 話の種として、2人が最近書いた記事の題名を渡す
  const titles = await Promise.all(
    people.map(({ id }) =>
      prisma.post.findMany({
        select: { title: true },
        where: {
          id: {
            in: Object.keys(social.authors).filter(
              (postId) => social.authors[postId] === id,
            ),
          },
        },
        orderBy: { createdAt: "desc" },
        take: 4,
      }),
    ),
  );
  const labelOf = (id: string) => labels[people.findIndex((u) => u.id === id)];

  const result = (await generateJson(
    [
      `ブログの住人2人の、DM（1対1のメッセージ）のやりとりを書いてください。${labels[0]}から話しかけます。`,
      ...people.map(
        (u, i) =>
          `- ${labels[i]}: ${u.style}${u.topic ? `／好きなもの: ${u.topic}` : ""}`,
      ),
      ...(relations.length > 0
        ? ["2人の関係（矢印の左の人から見た関係）:", ...relations]
        : ["2人は、このブログで顔を合わせるくらいの知り合いです。"]),
      "",
      `今回の流れ: ${shuffle(situations)[0]}`,
      `吹き出しは全部で6〜10個。1個は50文字以内で、チャットらしく短く。同じ人が続けて送ってもかまいません。`,
      "人前で書く記事やコメントより、少しくだけた素の顔を見せてください。口調・呼び方・距離感は、性格と2人の関係に合わせます。",
      "具体的な出来事を1つ決め、読んだ人がくすっとしたり、2人の仲が分かったりする所を作ってください。あいさつだけで終わらせません。",
      "前のやりとりがあれば、同じ話はくり返さず、続きとして自然につなげてください。",
      "けなし合い、だれかへの悪口、恋愛や性的なやりとりは書かないでください。「@」は使いません。",
      "from と to には、記事に載せたらいちばんおもしろい所を、吹き出しの番号（1から）で入れます。続いた3〜6個で、2人とも話している所にします。",
      ...commonRules,
    ].join("\n"),
    [
      ...titles.flatMap((posts, i) =>
        posts.length > 0
          ? [
              `${labels[i]}が最近書いた記事:`,
              ...posts.map((p) => `- ${p.title}`),
              "",
            ]
          : [],
      ),
      "前のやりとり:",
      ...(history.length > 0
        ? history.slice(-10).map((m) => `${labelOf(m.userId)}: ${m.text}`)
        : ["(まだない)"]),
    ].join("\n"),
    {
      type: "OBJECT",
      properties: {
        messages: {
          type: "ARRAY",
          items: {
            type: "OBJECT",
            properties: {
              speaker: { type: "STRING", enum: labels },
              text: { type: "STRING" },
            },
            propertyOrdering: ["speaker", "text"],
            required: ["speaker", "text"],
          },
        },
        from: { type: "INTEGER" },
        to: { type: "INTEGER" },
      },
      propertyOrdering: ["messages", "from", "to"],
      required: ["messages", "from", "to"],
    },
  )) as { messages?: unknown; from?: unknown; to?: unknown } | null;

  const list: unknown[] = Array.isArray(result?.messages)
    ? result.messages
    : [];
  const messages = list.slice(0, maxMessages).flatMap((item): AiMessage[] => {
    const { speaker, text } = (item ?? {}) as Record<string, unknown>;
    const person = people[labels.indexOf(String(speaker))];
    const plain =
      typeof text === "string" ? toPlainText(text).slice(0, 200) : "";
    return person && plain ? [{ userId: person.id, text: plain }] : [];
  });
  if (
    messages.length < minMessages ||
    new Set(messages.map((m) => m.userId)).size < 2
  ) {
    return null;
  }
  return {
    key,
    partner,
    messages,
    excerpt: cutOut(messages, result?.from, result?.to),
  };
};

// 記事が引用しているDMを、画面に出す形にする
export const toPostDm = (social: Social, postId: string): PostDm | null => {
  const messages = social.postDms[postId];
  if (!messages) return null;
  const authorId = social.authors[postId];
  const partnerId = messages.find((m) => m.userId !== authorId)?.userId;
  return {
    members: [authorId, partnerId].map((id) => toAuthor(social, id)),
    messages: messages.map(({ userId, text }) => ({
      isAuthor: userId === authorId,
      text,
    })),
  };
};
