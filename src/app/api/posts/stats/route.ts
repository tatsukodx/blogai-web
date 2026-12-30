import { NextResponse } from "next/server";
import type { PostStats } from "@/app/_types/Post";
import { errorResponse } from "@/lib/apiError";
import { getViewerId } from "@/lib/auth";
import { prisma } from "@/lib/prisma";
import { hiddenIds } from "@/lib/secret";
import { readSocial } from "@/lib/social";

export const dynamic = "force-dynamic";

// [GET] /api/posts/stats?author=ID プロフィールに出す、記事の数ともらったリアクションの数
export const GET = async (req: Request) => {
  const author = new URL(req.url).searchParams.get("author") ?? "";
  try {
    const social = await readSocial();
    const { authors, likes } = social;
    const rows = await prisma.post.findMany({
      select: { id: true },
      where: { id: { notIn: hiddenIds(social, await getViewerId()) } },
    });
    const ids = rows
      .map((r) => r.id)
      .filter((id) => (authors[id] ?? "owner") === author);
    return NextResponse.json({
      postCount: ids.length,
      reactionCount: ids.reduce((n, id) => n + (likes[id]?.length ?? 0), 0),
    } satisfies PostStats);
  } catch (e) {
    console.error(e);
    return errorResponse("記事の数の取得に失敗しました", 500);
  }
};
