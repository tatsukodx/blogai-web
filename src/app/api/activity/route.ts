import { postIntervalLimits, type AutoPostStatus } from "@/app/_types/AutoPost";
import { after, NextResponse } from "next/server";
import type { User } from "@/app/_types/User";
import { pickRelay } from "@/lib/play";
import {
  addPastComments,
  continueTalk,
  finishAiPost,
  joinPlay,
} from "@/lib/addComments";
import { activeUsers } from "@/lib/appear";
import { denyUnlessOwner, getViewerId } from "@/lib/auth";
import { errorResponse, readJson } from "@/lib/apiError";
import { pickDmSender, sendFirstDm } from "@/lib/dm";
import { addLateReply, pickLateTarget } from "@/lib/lateReply";
import { postAs } from "@/lib/postAs";
import { GeminiError } from "@/lib/gemini";
import { shuffle } from "@/lib/shuffle";
import { prisma } from "@/lib/prisma";
import { canSee } from "@/lib/secret";
import { readSocial, updateSocial, type Social } from "@/lib/social";

const recentPosts = 20; // いいねが付きやすい、新しい記事の数
export const dynamic = "force-dynamic";

// 次の自動投稿までの時間。設定した分数から、毎回 -20%〜+20% ずらす
const nextInterval = ({ postInterval }: Social) =>
  postInterval * (0.8 + Math.random() * 0.4) * 60 * 1000;

// 過去の記事にコメントしに行く間隔。毎回15〜30分のどこかにする
const nextPastInterval = () => (15 + Math.random() * 15) * 60 * 1000;
const maxPastComments = 40; // これ以上コメントのある記事には、もう行かない
const restTime = 3 * 60 * 60 * 1000; // 最近コメントが付いた記事は、しばらく休ませる

// コメントしに行く過去の記事を、くじ引きで選ぶ。コメントの少ない記事ほど選ばれやすい
const pickPastPost = <T extends { id: string }>(
  posts: T[], // 新しい順
  social: Social,
  now: number,
): T | undefined =>
  posts
    .slice(recentPosts)
    .flatMap((post) => {
      const comments = social.comments[post.id] ?? [];
      const lastAt = Date.parse(comments.at(-1)?.createdAt ?? "") || 0;
      if (comments.length >= maxPastComments || now - lastAt < restTime) {
        return [];
      }
      // 人が書いた記事や、人がコメントした記事は、選ばれやすくする
      const isAi = (id: string) => social.users.some((u) => u.id === id);
      const hasHuman = [
        social.authors[post.id] ?? "owner",
        ...comments.map((c) => c.userId),
      ].some((id) => !isAi(id));
      const weight = hasHuman ? 3 : 1;
      const power = (1 + comments.length / 10) / weight;
      return [{ post, order: Math.random() ** power }];
    })
    .sort((a, b) => b.order - a.order)[0]?.post;

// 次に書く人をくじ引きで選ぶ。続けて同じ人にならないよう、最近書いた人 (全体の半分) は休む
// 合計の数で比べると、新しい人が追いつくまで、その人ばかりになってしまう
const pickWriter = (users: User[], authorIds: (string | undefined)[]): User => {
  const recentIds = [...new Set(authorIds)]
    .filter((id) => users.some((u) => u.id === id))
    .slice(0, Math.floor(users.length / 2));
  return shuffle(users.filter((u) => !recentIds.includes(u.id)))[0];
};

// 自動投稿の結果を残す。画面を見ていない間に失敗しても、あとで設定から分かるように
const saveResult = (userName: string, error: string | null) =>
  updateSocial((social) => {
    social.lastAutoPost = { at: new Date().toISOString(), userName, error };
  });

// [GET] /api/activity 自動投稿が ON かどうかと、最後の結果
export const GET = async () => {
  try {
    const { autoPost, nextPostAt, postInterval, lastAutoPost } =
      await readSocial();
    return NextResponse.json({
      autoPost,
      nextPostAt,
      postInterval,
      last: lastAutoPost,
    } satisfies AutoPostStatus);
  } catch (e) {
    console.error(e);
    return errorResponse("設定の取得に失敗しました", 500);
  }
};

// [PUT] /api/activity 自動投稿の ON / OFF か、間隔 (分) を変える
export const PUT = async (req: Request) => {
  const denied = await denyUnlessOwner();
  if (denied) return denied;
  const { autoPost, postInterval } = ((await readJson(req)) ?? {}) as {
    autoPost?: unknown;
    postInterval?: unknown;
  };
  if (typeof autoPost !== "boolean" && typeof postInterval !== "number") {
    return errorResponse("リクエストの形式が正しくありません", 400);
  }
  const { min, max } = postIntervalLimits;
  if (
    typeof postInterval === "number" &&
    !(
      Number.isInteger(postInterval) &&
      postInterval >= min &&
      postInterval <= max
    )
  ) {
    return errorResponse(`間隔は${min}〜${max}分で入力してください`, 400);
  }
  try {
    await updateSocial((social) => {
      if (typeof autoPost === "boolean") social.autoPost = autoPost;
      if (typeof postInterval === "number") {
        social.postInterval = postInterval;
        // 次の投稿も、前の投稿から新しい間隔で数え直す
        const lastAt = Date.parse(social.lastAutoPost?.at ?? "") || Date.now();
        social.nextPostAt = lastAt + nextInterval(social);
      }
    });
    return NextResponse.json({ msg: "設定を変えました" });
  } catch (e) {
    console.error(e);
    return errorResponse("設定の変更に失敗しました", 500);
  }
};

// 遊びの続きは、7〜12分に1回
const nextPlayInterval = () => (7 + Math.random() * 5) * 60 * 1000;

// [POST] /api/activity ユーザーたちを少し動かす
// サイトを開いている間、画面から定期的に呼ばれる
export const POST = async () => {
  try {
    const posts = await prisma.post.findMany({
      select: { id: true, title: true },
      orderBy: { createdAt: "desc" },
    });

    const viewerId = await getViewerId();
    const { writer, pastPost, dmSender, lateTarget, relay } =
      await updateSocial((social) => {
        // 1. 記事やコメントに、3〜6件いいねする。新しい記事ほど付きやすい
        const targets = posts.flatMap(({ id }, i) => [
          {
            likes: (social.likes[id] ??= []),
            authorId: social.authors[id],
            weight: i < recentPosts ? 10 : 1,
          },
          ...(i < recentPosts ? (social.comments[id] ?? []) : []).map((c) => ({
            likes: c.likes,
            authorId: c.userId,
            weight: 1,
          })),
        ]);
        const candidates = targets.flatMap(({ likes, authorId, weight }) =>
          activeUsers(social)
            .filter((u) => u.id !== authorId && !likes.includes(u.id))
            .map((u) => ({
              likes,
              userId: u.id,
              order: Math.random() ** (1 / weight), // 重みが大きいほど1に近い
            })),
        );
        const count = 3 + Math.floor(Math.random() * 4);
        const chosen = candidates
          .sort((a, b) => b.order - a.order)
          .slice(0, count);
        for (const { likes, userId } of chosen) {
          if (!likes.includes(userId)) likes.push(userId);
        }

        // 2. 前の投稿から時間がたっていれば、次に書く人を決める
        const now = Date.now();
        const canPost =
          social.autoPost &&
          activeUsers(social).length > 0 &&
          now >= social.nextPostAt;
        let next: User | null = null;
        if (canPost) {
          next = pickWriter(
            activeUsers(social),
            posts.map(({ id }) => social.authors[id]),
          );
          // 書く前に記録して、同時に2回投稿されるのを防ぐ
          social.nextPostAt = now + nextInterval(social);
        }
        // 3. 投稿しない回なら、ときどき過去の記事にコメントしに行く
        const canVisit =
          social.autoPost &&
          !next &&
          activeUsers(social).length > 0 &&
          now >= social.nextPastAt;
        const past = canVisit
          ? pickPastPost(
              // 記事の題名が画面に出るので、見せられない記事は選ばない
              posts.filter(({ id }) => canSee(social, id, viewerId)),
              social,
              now,
            )
          : undefined;
        if (past) social.nextPastAt = now + nextPastInterval();

        // コメント欄の遊びが止まっていれば、住人どうしで続ける
        const canRelay = social.autoPost && now >= social.nextPlayAt;
        const nextRelay = canRelay ? pickRelay(social, now) : null;
        if (nextRelay) social.nextPlayAt = now + nextPlayInterval();

        // 4. 今サイトを開いている人に、DMで話しかける人を決める
        return {
          writer: next,
          pastPost: past,
          relay: nextRelay,
          dmSender: pickDmSender(social, viewerId, now),
          // 5. その人の前のコメントに、あとから返事をする
          lateTarget: social.autoPost
            ? pickLateTarget(social, viewerId, now)
            : null,
        };
      });

    if (dmSender) after(() => sendFirstDm(viewerId, dmSender));
    if (relay) {
      after(() => joinPlay(relay.postId, relay.commentId, relay.users));
    }
    if (lateTarget) after(() => addLateReply(viewerId, lateTarget));

    let newPost: { id: string; title: string; userName: string } | null = null;
    if (writer) {
      try {
        const post = await postAs(writer);
        newPost = { ...post, userName: writer.name };
        after(() => finishAiPost(post.id)); // 返事をしたあとに、裏で行う
        await saveResult(writer.name, null);
      } catch (e) {
        // AIが混んでいても、いいねなどは続ける。次の間隔でまた試す
        console.warn("自動投稿:", e instanceof Error ? e.message : e);
        await saveResult(
          writer.name,
          e instanceof GeminiError ? e.message : "記事を保存できませんでした",
        );
      }
    }

    let pastComment: (typeof newPost & { commentId: string }) | null = null;
    if (pastPost) {
      try {
        const since = new Date().toISOString();
        const comment = await addPastComments(pastPost.id);
        if (comment) pastComment = { ...pastPost, ...comment };
        after(() => continueTalk(pastPost.id, since));
      } catch (e) {
        console.warn(
          "過去の記事へのコメント:",
          e instanceof Error ? e.message : e,
        );
      }
    }
    return NextResponse.json({ newPost, pastComment });
  } catch (e) {
    console.error(e);
    return errorResponse("ユーザーの活動に失敗しました", 500);
  }
};
