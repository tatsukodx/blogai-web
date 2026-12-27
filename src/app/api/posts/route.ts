import { NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { getViewerId } from "@/lib/auth";
import { errorResponse } from "@/lib/apiError";
import { postSelect, toPost } from "@/lib/postQuery";
import { readSocial } from "@/lib/social";

export const dynamic = "force-dynamic"; // 毎回 DB から最新を取得する

// [GET] /api/posts 投稿記事の一覧 (新しい順)
// ふだんは新しい200件だけ。管理画面では ?all=1 を付けて全部を取る
export const GET = async (req: Request) => {
  const isAll = new URL(req.url).searchParams.has("all");
  try {
    const rows = await prisma.post.findMany({
      select: postSelect,
      orderBy: { createdAt: "desc" },
      take: isAll ? undefined : 200,
    });
    const social = await readSocial();
    const viewerId = await getViewerId();
    return NextResponse.json(rows.map((row) => toPost(row, social, viewerId)));
  } catch (e) {
    console.error(e);
    return errorResponse("投稿記事の取得に失敗しました", 500);
  }
};
