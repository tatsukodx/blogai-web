import { NextResponse } from "next/server";
import type { Prisma } from "@/generated/prisma/client";
import { prisma } from "@/lib/prisma";
import { getViewerId } from "@/lib/auth";
import { errorResponse } from "@/lib/apiError";
import { postSelect, toPosts } from "@/lib/postQuery";
import { kanaForms, searchText, toWords } from "@/lib/searchText";
import { hiddenIds } from "@/lib/secret";
import { readSocial, toAuthor, type Social } from "@/lib/social";

export const dynamic = "force-dynamic"; // 毎回 DB から最新を取得する

const defaultCount = 20;
const maxCount = 100;

// この人が書いた記事だけにする条件。管理人の記事は、書いた人の記録に入っていない
const writtenBy = (social: Social, id: string): Prisma.PostWhereInput => {
  const entries = Object.entries(social.authors);
  return id === "owner"
    ? { id: { notIn: entries.map(([postId]) => postId) } }
    : { id: { in: entries.filter((e) => e[1] === id).map((e) => e[0]) } };
};

// 題名・本文・書いた人の名前のどれかに、その言葉が入っている条件
const matches = (social: Social, word: string): Prisma.PostWhereInput => {
  const has = (id: string) =>
    searchText(toAuthor(social, id).name).includes(searchText(word));
  const writers = [...new Set(["owner", ...Object.values(social.authors)])];
  return {
    OR: [
      ...kanaForms(word).flatMap((form) => {
        // % と _ は「何でもよい」という意味の記号なので、ただの文字として探す
        const text = form.replace(/[\\%_]/g, "\\$&");
        const contains = { contains: text, mode: "insensitive" as const };
        return [{ title: contains }, { content: contains }];
      }),
      ...writers.filter(has).map((id) => writtenBy(social, id)),
    ],
  };
};

// 今よく見られていそうな記事を、上から選ぶ。exclude (もう見た記事) は除く
// リアクションやコメントが多く、新しいほど上に来る。毎回同じ順にならないよう、少しくじを混ぜる
const pickTrendIds = async (
  social: Social,
  count: number,
  exclude: string[],
) => {
  const rows = await prisma.post.findMany({
    select: { id: true, createdAt: true },
    where: { id: { notIn: exclude } },
  });
  const isHuman = (id: string) => !social.users.some((u) => u.id === id);
  const scoreOf = ({ id, createdAt }: (typeof rows)[number]) => {
    const likes = social.likes[id] ?? [];
    const comments = social.comments[id] ?? [];
    const byHuman =
      likes.filter(isHuman).length +
      comments.filter((c) => isHuman(c.userId)).length;
    const hours = (Date.now() - createdAt.getTime()) / 3600000;
    const heat = 1 + likes.length + comments.length * 1.5 + byHuman * 5;
    return (heat / (hours + 6) ** 0.8) * (0.6 + Math.random() * 0.8);
  };
  return rows
    .map((row) => ({ id: row.id, score: scoreOf(row) }))
    .sort((a, b) => b.score - a.score)
    .slice(0, count)
    .map((r) => r.id);
};

// [GET] /api/posts 投稿記事の一覧 (新しい順)。少しずつ返すので、続きは before を付けて頼む
// ?before=日時 それより前の記事 / ?tag= / ?author= / ?q=探す言葉 (空白で区切ると、全部に合うもの) / ?limit=数
// ?trend=1 盛り上がっている順 (トレンド用)。?exclude= に、もう見た記事のIDをカンマでつなぐ
export const GET = async (req: Request) => {
  const params = new URL(req.url).searchParams;
  const count = Math.min(
    maxCount,
    Math.max(1, Math.floor(Number(params.get("limit"))) || defaultCount),
  );
  const before = new Date(params.get("before") ?? "");
  const tag = params.get("tag");
  const author = params.get("author");
  const words = toWords(params.get("q") ?? "");
  try {
    const social = await readSocial();
    const viewerId = await getViewerId();
    const hidden = hiddenIds(social, viewerId); // 見せてはいけない記事
    if (params.has("trend")) {
      const exclude = (params.get("exclude") ?? "").split(",").filter(Boolean);
      const ids = await pickTrendIds(social, count, [...exclude, ...hidden]);
      const rows = await prisma.post.findMany({
        select: postSelect,
        where: { id: { in: ids } },
      });
      rows.sort((a, b) => ids.indexOf(a.id) - ids.indexOf(b.id));
      return NextResponse.json(await toPosts(rows, social, viewerId));
    }
    const rows = await prisma.post.findMany({
      select: postSelect,
      where: {
        AND: [
          { id: { notIn: hidden } },
          ...(Number.isNaN(before.getTime())
            ? []
            : [{ createdAt: { lt: before } }]),
          ...(tag
            ? [{ categories: { some: { category: { name: tag } } } }]
            : []),
          ...(author ? [writtenBy(social, author)] : []),
          ...words.map((word) => matches(social, word)),
        ],
      },
      orderBy: { createdAt: "desc" },
      take: count,
    });
    return NextResponse.json(await toPosts(rows, social, viewerId));
  } catch (e) {
    console.error(e);
    return errorResponse("投稿記事の取得に失敗しました", 500);
  }
};
