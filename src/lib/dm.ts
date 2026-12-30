import type { Message, MessageView } from "@/app/_types/User";
import {
  describeQuotes,
  isRelatedTo,
  pickQuoteCandidates,
  writeDm,
} from "@/lib/aiWriter";
import { activeUsers } from "@/lib/appear";
import { postImageFolder, readForAi } from "@/lib/cleanImages";
import { canMakeImage, makeImage } from "@/lib/makeImage";
import { findMentions } from "@/lib/mentions";
import { prisma } from "@/lib/prisma";
import { loadQuotes } from "@/lib/quotes";
import { toDmReactions } from "@/lib/reactions";
import { shuffle } from "@/lib/shuffle";
import { toStickerView } from "@/lib/stickers";
import {
  mentionable,
  readSocial,
  updateSocial,
  type Chat,
  type Social,
} from "@/lib/social";

// DM (1対1のやりとり)。人 (管理人か友達) ごとに分けて保存し、ほかの人には見せない

const maxSaved = 200; // 1人のユーザーにつき残しておくメッセージの数
const maxImagesToRead = 3; // 1回の返事で見てもらう画像の数
const firstQuoteRate = 0.6; // 向こうから話しかけるとき、記事やコメントを引用する割合
const replyQuoteRate = 0.4; // 返事のとき、引用できるものをAIに見せる割合

export const newMessage = (
  message: Omit<Message, "id" | "createdAt">,
): Message => ({
  ...message,
  id: crypto.randomUUID(),
  createdAt: new Date().toISOString(),
});

export const getChat = (
  social: Social,
  viewerId: string,
  userId: string,
): Chat => social.chats[viewerId]?.[userId] ?? { messages: [], readAt: "" };

// 相手から届いて、まだ見ていないメッセージがあるか
export const isUnread = ({ messages, readAt }: Chat) => {
  const last = messages.at(-1);
  return !!last && !last.isMine && last.createdAt > readAt;
};

const imagesOf = (messages: { image?: string }[]) =>
  messages.flatMap((m) => m.image ?? []);

// 画面に出す形にする。引用の中身を入れる
export const toMessageViews = async (
  messages: Message[],
  social: Social,
  viewerId: string,
  partnerId: string,
): Promise<MessageView[]> => {
  const toQuote = await loadQuotes(
    messages.flatMap((m) => m.quote ?? []),
    social,
    viewerId,
  );
  return messages.map(({ quote, sticker, reactions, ...message }) => ({
    ...message,
    ...toStickerView(social, sticker),
    mentions: findMentions(message.text, mentionable(social)),
    ...(quote && { quote: toQuote(quote) }),
    reactions: toDmReactions(social, reactions, partnerId, viewerId),
  }));
};

// もう使っていない画像を消す
export const removeDmImages = async (urls: string[]) => {
  if (urls.length === 0) return;
  const { chats, postDms } = await readSocial();
  const used = new Set([
    ...Object.values(chats)
      .flatMap((byUser) => Object.values(byUser))
      .flatMap((chat) => imagesOf(chat.messages)),
    // 記事に載せたDMの画像は、DMを消しても残す
    ...Object.values(postDms).flatMap(imagesOf),
  ]);
  for (const url of new Set(urls)) {
    if (used.has(url)) continue;
    const inPosts = await prisma.post.count({
      where: { OR: [{ content: { contains: url } }, { coverImageURL: url }] },
    });
    if (inPosts === 0) await postImageFolder.remove(url.split("/").at(-1)!);
  }
};

// メッセージを足して、最新のやりとりを返す。ユーザーがいなければ null
export const addMessages = async (
  viewerId: string,
  userId: string,
  added: Message[],
): Promise<Message[] | null> => {
  const result = await updateSocial((social) => {
    if (!social.users.some((u) => u.id === userId)) return null;
    const chat = getChat(social, viewerId, userId);
    const all = [...chat.messages, ...added];
    const messages = all.slice(-maxSaved);
    (social.chats[viewerId] ??= {})[userId] = {
      messages,
      // 自分が送ったなら、そこまでは読んでいる
      readAt: added.some((m) => m.isMine)
        ? new Date().toISOString()
        : chat.readAt,
    };
    return { messages, dropped: imagesOf(all.slice(0, -maxSaved)) };
  });
  if (!result) return null;
  await removeDmImages(result.dropped);
  return result.messages;
};

export const clearChat = async (viewerId: string, userId: string) => {
  const urls = await updateSocial((social) => {
    const { messages } = getChat(social, viewerId, userId);
    delete social.chats[viewerId]?.[userId];
    return imagesOf(messages);
  });
  await removeDmImages(urls);
};

// 返事か、向こうからの最初のメッセージを書いてもらって保存する
export const receiveDm = async (
  viewerId: string,
  userId: string,
  isFirst: boolean,
): Promise<Message[] | null> => {
  const social = await readSocial();
  const user = social.users.find((u) => u.id === userId);
  if (!user) return null;
  const history = getChat(social, viewerId, userId).messages;

  // まだ返事をもらっていない分に付いている画像を見せる
  const lastReply = history.findLastIndex((m) => !m.isMine);
  const asked = isFirst
    ? []
    : history
        .slice(lastReply + 1)
        .filter((m) => m.image)
        .slice(-maxImagesToRead);
  const images = (
    await Promise.all(
      asked.map(async ({ id, image }) => {
        const file = await readForAi(image!);
        return file ? [{ id, ...file }] : [];
      }),
    )
  ).flat();

  // 今回の分は中身までくわしく、前の分は題名だけを伝える
  const unanswered = history.slice(lastReply + 1).map((m) => m.id);
  const recent = history.slice(-20);
  const quoteNotes = await describeQuotes(recent, unanswered, social, viewerId);
  // つらい話の途中などで割り込まないよう、返事のときは毎回は候補を渡さない
  const canQuote = isFirst || Math.random() < replyQuoteRate;
  const candidates = canQuote
    ? await pickQuoteCandidates(user, social, history)
    : [];

  const reply = await writeDm({
    user,
    viewerId,
    history,
    social,
    isFirst,
    images,
    canSendImage: await canMakeImage(),
    quoteNotes,
    candidates,
    mustQuote: isFirst && Math.random() < firstQuoteRate,
  });
  const picture = reply.imagePrompt ? await makeImage(reply.imagePrompt) : null;

  // 次からは画像を送り直さずに済むよう、見た内容を文章で残す
  if (images.length > 0) {
    await updateSocial((latest) => {
      const { messages } = getChat(latest, viewerId, userId);
      images.forEach(({ id }, i) => {
        const message = messages.find((m) => m.id === id);
        const note = reply.imageNotes[i];
        if (message && note) message.note = note;
      });
    });
  }
  const lastMine = history.findLast((m) => m.isMine);
  if (reply.reaction && lastMine) {
    await updateSocial((latest) => {
      const { messages } = getChat(latest, viewerId, userId);
      const message = messages.find((m) => m.id === lastMine.id);
      if (message) {
        message.reactions = { ...message.reactions, theirs: reply.reaction };
      }
    });
  }
  const sign = { ...(isFirst && { isFirst }), ...reply.mark };
  return addMessages(viewerId, userId, [
    ...reply.texts.map((text, i) =>
      newMessage({
        isMine: false,
        text,
        ...(i === 0 && reply.quote && { quote: reply.quote }), // 最初の吹き出しに付ける
        ...sign,
      }),
    ),
    ...(reply.sticker
      ? [
          newMessage({
            isMine: false,
            text: "",
            sticker: reply.sticker,
            ...sign,
          }),
        ]
      : []),
    ...(picture
      ? [
          newMessage({
            isMine: false,
            text: "",
            image: picture,
            note: reply.imagePrompt,
            ...sign,
          }),
        ]
      : reply.imagePrompt && !isFirst
        ? // 「送るね」と言ったのに何も届かないと分かりにくいので、失敗したことを知らせる
          [
            newMessage({
              isMine: false,
              text: "（画像をうまく作れませんでした。少したってから、もう一度頼んでみてください）",
            }),
          ]
        : []),
  ]);
};

// ---- 向こうから話しかける ----

const minute = 60 * 1000;
const maxUnread = 8; // まだ読んでいない「向こうからのDM」がこの数あれば、もう送らない
const waitingTime = 6 * 60 * minute; // 返事が無い人が、次にまた話しかけるまでの時間
const retryTime = 3 * minute; // AIの混雑などで書けなかったとき、次に試すまでの時間
// 次に話しかけるまでの時間。15〜40分のどこか
const nextInterval = () => (15 + Math.random() * 25) * minute;
const firstInterval = () => (2 + Math.random() * 3) * minute; // 初めての人は2〜5分

// サイトを開いている人に、だれが話しかけるかを決める。まだなら null
export const pickDmSender = (
  social: Social,
  viewerId: string,
  now: number,
): string | null => {
  if (viewerId !== "me" && !social.guests[viewerId]) return null;
  if (social.dmOff.includes(viewerId)) return null;
  const nextAt = social.nextDmAt[viewerId];
  if (nextAt === undefined) {
    social.nextDmAt[viewerId] = now + firstInterval();
    return null;
  }
  if (now < nextAt) return null;
  social.nextDmAt[viewerId] = now + nextInterval();

  const lastOf = (userId: string) =>
    getChat(social, viewerId, userId).messages.at(-1);
  const ageOf = (message: Message) => now - Date.parse(message.createdAt);
  // 話しかけたばかりで、まだ返事をもらっていない人
  const isWaiting = (userId: string) => {
    const last = lastOf(userId);
    return !!last?.isFirst && ageOf(last) < waitingTime;
  };
  const users = activeUsers(social).map((u) => u.id);
  // 読んだものは数えない。返事をしなくても、読んでいればまた届く
  const unread = users.filter(
    (id) => lastOf(id)?.isFirst && isUnread(getChat(social, viewerId, id)),
  );
  if (unread.length >= maxUnread) return null;

  const candidates = users.filter((id) => {
    const last = lastOf(id);
    // 話している最中の人は、割り込まない
    return !isWaiting(id) && (!last || ageOf(last) > 10 * minute);
  });
  const personId = viewerId === "me" ? "owner" : viewerId;
  const score = (id: string) =>
    (isRelatedTo(social, id, personId) ? 0.5 : 0) +
    (lastOf(id) ? 0.3 : 0) +
    Math.random();
  return (
    shuffle(candidates)
      .map((id) => ({ id, score: score(id) }))
      .sort((a, b) => b.score - a.score)[0]?.id ?? null
  );
};

export const sendFirstDm = async (
  viewerId: string,
  userId: string,
): Promise<void> => {
  try {
    await receiveDm(viewerId, userId, true);
  } catch (e) {
    console.warn("向こうからのDM:", e instanceof Error ? e.message : e);
    await updateSocial((social) => {
      social.nextDmAt[viewerId] = Date.now() + retryTime;
    }).catch(console.error);
  }
};
