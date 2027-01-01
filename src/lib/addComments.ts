import {
  authorIdOf,
  dmLines,
  findCalls,
  findFans,
  findFight,
  pickChatters,
  pickReaders,
  pickResponders,
  writeChat,
  writeComments,
  writeFight,
  writeReplies,
} from "@/lib/aiWriter";
import type { User } from "@/app/_types/User";
import { lastPlay, mentionsPlay, pickJoiner, playParents } from "@/lib/play";
import { asPostImages, commentText } from "@/lib/commentText";
import { toPostDm } from "@/lib/dmQuote";
import { comesWhenCalled } from "@/lib/appear";
import { GeminiError } from "@/lib/gemini";
import { noteImages } from "@/lib/imageNotes";
import type { Quiet } from "@/lib/notices";
import { prisma } from "@/lib/prisma";
import { findMentions } from "@/lib/mentions";
import {
  findComment,
  quotedPersonIds,
  quotedTalkLines,
  quoteOf,
  talkLines,
  threadOf,
} from "@/lib/quotes";
import { isSecret } from "@/lib/secret";
import {
  commenterName,
  readSocial,
  toAuthor,
  updateSocial,
  type Social,
  type StoredComment,
} from "@/lib/social";
import { tidyImages } from "@/lib/tidyImages";
import { refillTopics } from "@/lib/topicStock";

// 今コメントを書いている途中の記事。同じ記事に二重で頼まないための記録
const globalForComments = globalThis as unknown as {
  writingComments?: Map<string, Promise<Social>>;
};
const writing = (globalForComments.writingComments ??= new Map());

export const findPost = async (postId: string) => {
  const select = {
    id: true,
    title: true,
    content: true,
    coverImageURL: true,
    createdAt: true,
  } as const;
  const post = await prisma.post.findUnique({ where: { id: postId }, select });
  if (!post) throw new GeminiError("投稿記事が見つかりませんでした", 404);
  // ほかの記事を引用していれば、その内容もコメントする人に伝える
  const social = await readSocial();
  const quoteRef = quoteOf(social, postId);
  const ref = quoteRef && !isSecret(social, quoteRef.postId) ? quoteRef : null;
  const quoted = ref
    ? await prisma.post.findUnique({ where: { id: ref.postId }, select })
    : null;
  const comment = ref && findComment(social, ref);
  const talkNames = ref?.talkIds
    ? quotedPersonIds(social, ref).map((id) => toAuthor(social, id).name)
    : [];
  const dm = social.postDms[postId];
  const card = toPostDm(social, postId);
  return {
    ...post,
    isSecret: isSecret(social, postId),
    ...(dm && {
      dm: {
        partnerName: card!.members[1].name,
        lines: dmLines(dm, social),
      },
    }),
    ...(quoted && {
      quoted: {
        ...quoted,
        authorName: toAuthor(social, social.authors[quoted.id]).name,
        ...(comment && {
          talk: {
            name: commenterName(social, comment),
            text: commentText(comment, social),
            lines: talkLines(social, quoted.id, comment.id),
          },
        }),
        ...(talkNames.length > 0 && {
          talk: {
            name: talkNames.join("・"),
            text: "",
            lines: quotedTalkLines(social, ref!),
          },
        }),
      },
    }),
  };
};

// 記事の内容と関係のある人を探す。失敗しても、コメントはいつも通り付ける
const fansOf = async (
  post: Awaited<ReturnType<typeof findPost>>,
  social: Social,
): Promise<Map<string, string>> => {
  try {
    return await findFans(post, social);
  } catch (e) {
    console.warn("関係のある人探し:", e instanceof Error ? e.message : e);
    return new Map();
  }
};

const readerJoinRate = 0.7; // 記事を読みに来た人が、続いている遊びに加わる割合
const freshTime = 24 * 60 * 60 * 1000; // これより前に止まった遊びには、加わらない

// 住人が出した最後の手に続けて、遊びに加わる。失敗しても、ほかには影響しない
export const joinPlay = async (
  postId: string,
  lastId: string,
  users: User[],
  quiet?: Quiet,
): Promise<void> => {
  try {
    const social = await readSocial();
    const list = social.comments[postId] ?? [];
    const last = list.find((c) => c.id === lastId);
    // もうだれかが続けていたら、列が分かれるので加わらない
    const isOpen = (comments: StoredComment[]) =>
      comments.some((c) => c.id === lastId) &&
      !comments.some((c) => c.replyTo === lastId);
    if (!last || !isOpen(list)) return;
    if (Date.now() - Date.parse(last.createdAt) > freshTime) return;
    const post = await findPost(postId);
    const added = await writeReplies(post, last, users, social, true);
    // 遊んでいた人間にも、知らせが届くようにする
    const human = threadOf(social, postId, lastId).findLast(
      (c) => !social.users.some((u) => u.id === c.userId),
    );
    if (human && added[0]) added[0].alsoTo = [human.id];
    await updateSocial((latest) => {
      const now = latest.comments[postId] ?? [];
      if (isOpen(now)) latest.comments[postId] = [...now, ...added];
    }, quiet);
  } catch (e) {
    console.warn("遊びへの参加:", e instanceof Error ? e.message : e);
  }
};

const run = async (
  postId: string,
  count: number,
  callsFans: boolean,
  isPast: boolean,
): Promise<Social> => {
  const post = await findPost(postId);
  await noteImages(post);
  const social = await readSocial();
  const fans = callsFans ? await fansOf(post, social) : new Map();
  // 関係のある人は全員来る。それだけで席が埋まらないように、1人分は空けておく
  const seats = fans.size > 0 ? Math.max(count, fans.size + 1) : count;
  const readers = pickReaders(social, postId, post.content, seats, fans);
  if (readers.length === 0) {
    throw new GeminiError("コメントできるユーザーがいません", 400);
  }
  const { added, reactions } = await writeComments(
    post,
    readers,
    social,
    fans,
    isPast,
  );
  const saved = await updateSocial((latest) => {
    latest.comments[postId] = [...(latest.comments[postId] ?? []), ...added];
    // コメントした人は、記事にも自分で選んだステッカーを付ける (人数は保存するときにそろう)
    latest.reactions[postId] = { ...reactions, ...latest.reactions[postId] };
    return latest;
  });
  // コメント欄で遊びが続いていれば、読みに来た人のうち1人が加わることがある
  const last = saved.comments[postId].findLast((c) => c.play);
  if (!last || Math.random() >= readerJoinRate) return saved;
  const reader = pickJoiner(saved, postId, last, [], readers);
  if (reader) await joinPlay(postId, last.id, [reader]);
  return readSocial();
};

// ユーザーたちにコメントを書いてもらい、保存する
// 書いている途中にもう一度呼ばれたら、同じ結果を待つ
// callsFans が true なら、記事の内容と関係のある人も呼んでくる
// isPast が true なら、過去の記事を読みに来た人として書く
export const addComments = (
  postId: string,
  count: number,
  callsFans = true,
  isPast = false,
): Promise<Social> => {
  const current = writing.get(postId);
  if (current) return current;
  const request = run(postId, count, callsFans, isPast).finally(() =>
    writing.delete(postId),
  );
  writing.set(postId, request);
  return request;
};

const maxCalled = 6; // @で呼ばれて一度に来る人数の上限

// 記事の中で@で呼ばれていて、まだコメントしていない人の数
const countCalled = async (postId: string): Promise<number> => {
  const { content } = await findPost(postId);
  const social = await readSocial();
  const doneIds = (social.comments[postId] ?? []).map((c) => c.userId);
  const callable = social.users.filter((u) => comesWhenCalled(u, false));
  const called = findMentions(content, callable).filter(
    ({ id }) => id !== authorIdOf(social, postId) && !doneIds.includes(id),
  );
  return Math.min(called.length, maxCalled);
};

const minFirstComments = 7; // 投稿された直後に、最低でも付けるコメントの数
const maxFirstTries = 3; // 足りないときや失敗したときに、頼み直すのもふくめた回数

// 新しい記事に来る人数。最低の数から、2人多いところまででランダム
export const firstReaders = () =>
  minFirstComments + Math.floor(Math.random() * 3);

// 投稿された直後に、裏でコメントを付けておく。最低の数に足りなければ、足りない分を頼み直す
// 失敗しても投稿には影響しない (記事を開いたときに、もう一度頼む)
export const addFirstComments = async (postId: string): Promise<void> => {
  try {
    const since = new Date().toISOString();
    for (let i = 0; i < maxFirstTries; i++) {
      const done = (await readSocial()).comments[postId]?.length ?? 0;
      if (done >= minFirstComments) break;
      try {
        await (done === 0
          ? addComments(
              postId,
              Math.max(firstReaders(), await countCalled(postId)),
            )
          : addComments(postId, minFirstComments - done, false));
      } catch (e) {
        console.warn("最初のコメント:", e instanceof Error ? e.message : e);
      }
    }
    await continueTalk(postId, since);
  } catch (e) {
    console.warn("最初のコメント:", e instanceof Error ? e.message : e);
  }
};

// 険悪なコメントがあれば、言い合いを続けてもらう。なければ何もしない (AIも呼ばない)
// since を渡すと、それより前のコメントがきっかけの言い合いは続けない
const continueFight = async (
  postId: string,
  since = "",
  quiet?: Quiet,
): Promise<void> => {
  try {
    const social = await readSocial();
    const fight = findFight(social, postId);
    if (!fight || fight.start.createdAt < since) return;
    const added = await writeFight(await findPost(postId), fight, social);
    await updateSocial((latest) => {
      const list = latest.comments[postId] ?? [];
      // 書いている間に、元のコメントが消されたり、だれかが返事をしたりしていたら載せない
      const isOpen =
        list.some((c) => c.id === fight.start.id) &&
        !list.some((c) => c.replyTo === fight.start.id);
      if (isOpen) latest.comments[postId] = [...list, ...added];
    }, quiet);
  } catch (e) {
    console.warn("言い合いの続き:", e instanceof Error ? e.message : e);
  }
};

// @で呼ばれた住人に来てもらう。1回に応えるのは2つのコメントまで
const answerCalls = async (
  postId: string,
  since: string,
  quiet?: Quiet,
): Promise<void> => {
  const calls = findCalls(await readSocial(), postId, since).slice(0, 2);
  for (const { comment, users } of calls) {
    try {
      // 遊びに呼ばれたのなら、呼んだコメントではなく、いちばん新しい手に続ける
      const social = await readSocial();
      const post = await findPost(postId);
      const thread = threadOf(social, postId, comment.id);
      const last =
        lastPlay(social, postId, comment.id) ??
        (mentionsPlay([post.title, post.content, ...thread.map((c) => c.text)])
          ? thread.at(-1)
          : undefined);
      if (last) {
        const called = users.filter((u) => u.id !== last.userId);
        if (called.length > 0) await joinPlay(postId, last.id, called, quiet);
        continue;
      }
      const added = await writeReplies(post, comment, users, social);
      await updateSocial((latest) => {
        const list = latest.comments[postId] ?? [];
        if (!list.some((c) => c.id === comment.id)) return; // 消されていた
        const isNew = (c: { userId: string; replyTo?: string }) =>
          !list.some((o) => o.userId === c.userId && o.replyTo === c.replyTo);
        latest.comments[postId] = [...list, ...added.filter(isNew)];
      }, quiet);
    } catch (e) {
      console.warn("呼ばれた人の返事:", e instanceof Error ? e.message : e);
    }
  }
};

// 人間のコメントに返事が付いたあと、住人どうしも交ざって会話を続ける
export const continueChat = async (
  postId: string,
  commentId: string,
  quiet?: Quiet,
): Promise<void> => {
  try {
    const social = await readSocial();
    const speakers = pickChatters(social, postId, commentId);
    const comment = social.comments[postId]?.find((c) => c.id === commentId);
    if (!comment || speakers.length === 0) return;
    const added = await writeChat(
      await findPost(postId),
      comment,
      speakers,
      social,
    );
    await updateSocial((latest) => {
      const list = latest.comments[postId] ?? [];
      // 書いている間に元のコメントが消されていたら、載せない
      if (list.some((c) => c.id === commentId)) {
        latest.comments[postId] = [...list, ...added];
      }
    }, quiet);
  } catch (e) {
    console.warn("会話の続き:", e instanceof Error ? e.message : e);
  }
};

// コメントが付いたあとの続き。呼ばれた人が来て、険悪なら言い合いになる
// 言い合いの中で助っ人が呼ばれたら、その人が来てもう一度だけ続く
export const continueTalk = async (
  postId: string,
  since: string,
  quiet?: Quiet,
): Promise<void> => {
  try {
    await answerCalls(postId, since, quiet);
    const fightAt = new Date().toISOString();
    await continueFight(postId, "", quiet);
    const isHelperCalled =
      findCalls(await readSocial(), postId, fightAt).length > 0;
    if (!isHelperCalled) return;
    await answerCalls(postId, fightAt, quiet);
    await continueFight(postId, fightAt, quiet); // 助っ人が仲裁したら、ここで終わる
  } catch (e) {
    console.warn("会話の続き:", e instanceof Error ? e.message : e);
  }
};

// 過去の記事に、1〜3人がコメントしに行く。最初に書いた人のコメントを返す
export const addPastComments = async (
  postId: string,
): Promise<{ commentId: string; userName: string } | null> => {
  const before = (await readSocial()).comments[postId]?.map((c) => c.id) ?? [];
  const count = 1 + Math.floor(Math.random() * 3);
  const social = await addComments(postId, count, false, true);
  const first = social.comments[postId]?.find(
    (c) =>
      !before.includes(c.id) &&
      c.userId !== authorIdOf(social, postId) &&
      social.users.some((u) => u.id === c.userId),
  );
  return first
    ? { commentId: first.id, userName: commenterName(social, first) }
    : null;
};

// AIが記事を書いたあとの仕事。コメントを付け、題材の補充と画像の片づけもしておく
export const finishAiPost = async (postId: string): Promise<void> => {
  await addFirstComments(postId);
  await refillTopics();
  await tidyImages();
};

// 記事を直して@を書き足したときに、呼ばれた人にだけ来てもらう
export const addCalledComments = async (postId: string): Promise<void> => {
  try {
    const count = await countCalled(postId);
    if (count > 0) {
      const since = new Date().toISOString();
      await addComments(postId, count, false);
      await continueTalk(postId, since);
    }
  } catch (e) {
    console.warn("呼ばれた人のコメント:", e instanceof Error ? e.message : e);
  }
};

// 自分が書いたコメントに返事をしてもらい、保存する (同じコメントには1回だけ)
export const addReplies = async (
  postId: string,
  commentId: string,
  viewerId: string,
  quiet?: Quiet,
): Promise<Social> => {
  const post = await findPost(postId);
  const findMine = (from: Social) =>
    from.comments[postId]?.find(
      (c) =>
        c.id === commentId &&
        c.userId === (viewerId === "me" ? "owner" : viewerId),
    );
  const saved = findMine(await readSocial());
  await noteImages(post);
  if (saved?.image) {
    await noteImages({ title: post.title, ...asPostImages(saved) });
  }
  const social = await readSocial();
  const comment = findMine(social);
  if (!comment) throw new GeminiError("コメントが見つかりませんでした", 404);
  const isAi = (userId: string) => social.users.some((u) => u.id === userId);
  if (
    social.comments[postId].some(
      (c) => c.replyTo === commentId && isAi(c.userId),
    )
  ) {
    return social;
  }
  const responders = pickResponders(social, postId, comment);
  if (responders.length === 0) return social;
  const added = await writeReplies(post, comment, responders, social);
  // 返信ボタンを押さずに遊びを続けたときは、同じ列につなぐ
  const continued =
    !comment.replyTo && added.some((c) => c.play)
      ? playParents(social, postId, comment)[0]
      : undefined;
  return updateSocial((latest) => {
    const list = latest.comments[postId] ?? [];
    const mine = list.find((c) => c.id === commentId);
    if (mine && continued && list.some((c) => c.id === continued.id)) {
      mine.replyTo = continued.id;
    }
    // 書いている間に元のコメントが消されていたら、返事も載せない
    if (list.some((c) => c.id === commentId)) {
      latest.comments[postId] = [...list, ...added];
    }
    return latest;
  }, quiet);
};
