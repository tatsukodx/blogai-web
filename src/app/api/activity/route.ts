import { after, NextResponse } from "next/server";
import type { User } from "@/app/_types/User";
import { finishAiPost } from "@/lib/addComments";
import { activeUsers } from "@/lib/appear";
import { denyUnlessOwner, getViewerId } from "@/lib/auth";
import { errorResponse, readJson } from "@/lib/apiError";
import { pickDmSender, sendFirstDm } from "@/lib/dm";
import { writePost } from "@/lib/aiWriter";
import { shuffle } from "@/lib/shuffle";
import { prisma } from "@/lib/prisma";
import { readSocial, updateSocial } from "@/lib/social";

const recentPosts = 20; // いいねが付きやすい、新しい記事の数
export const dynamic = "force-dynamic";

// 自動投稿の間隔。毎回3〜5分のどこかにする
const nextInterval = () => (3 + Math.random() * 2) * 60 * 1000;

// 次に書く人をくじ引きで選ぶ。続けて同じ人にならないよう、最近書いた人 (全体の半分) は休む
// 合計の数で比べると、新しい人が追いつくまで、その人ばかりになってしまう
const pickWriter = (users: User[], authorIds: (string | undefined)[]): User => {
  const recentIds = [...new Set(authorIds)]
    .filter((id) => users.some((u) => u.id === id))
    .slice(0, Math.floor(users.length / 2));
  return shuffle(users.filter((u) => !recentIds.includes(u.id)))[0];
};

// [GET] /api/activity 自動投稿が ON かどうか
export const GET = async () => {
  try {
    const { autoPost } = await readSocial();
    return NextResponse.json({ autoPost });
  } catch (e) {
    console.error(e);
    return errorResponse("設定の取得に失敗しました", 500);
  }
};

// [PUT] /api/activity 自動投稿の ON / OFF を切り替える
export const PUT = async (req: Request) => {
  const denied = await denyUnlessOwner();
  if (denied) return denied;
  const body = (await readJson(req)) as { autoPost?: unknown } | null;
  const autoPost = body?.autoPost;
  if (typeof autoPost !== "boolean") {
    return errorResponse("リクエストの形式が正しくありません", 400);
  }
  try {
    await updateSocial((social) => {
      social.autoPost = autoPost;
    });
    return NextResponse.json({ autoPost });
  } catch (e) {
    console.error(e);
    return errorResponse("設定の変更に失敗しました", 500);
  }
};

// [POST] /api/activity ユーザーたちを少し動かす
// サイトを開いている間、画面から定期的に呼ばれる
export const POST = async () => {
  try {
    const posts = await prisma.post.findMany({
      select: { id: true },
      orderBy: { createdAt: "desc" },
    });

    const viewerId = await getViewerId();
    const { writer, dmSender } = await updateSocial((social) => {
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
        social.nextPostAt = now + nextInterval();
      }
      // 3. 今サイトを開いている人に、DMで話しかける人を決める
      return { writer: next, dmSender: pickDmSender(social, viewerId, now) };
    });

    if (dmSender) after(() => sendFirstDm(viewerId, dmSender));

    let newPost: { id: string; title: string; userName: string } | null = null;
    if (writer) {
      try {
        const post = await writePost(writer, await readSocial());
        newPost = { ...post, userName: writer.name };
        after(() => finishAiPost(post.id)); // 返事をしたあとに、裏で行う
      } catch (e) {
        // AIが混んでいても、いいねなどは続ける。次の間隔でまた試す
        console.warn("自動投稿:", e instanceof Error ? e.message : e);
      }
    }
    return NextResponse.json({ newPost });
  } catch (e) {
    console.error(e);
    return errorResponse("ユーザーの活動に失敗しました", 500);
  }
};
