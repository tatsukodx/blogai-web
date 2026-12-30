import { NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { errorResponse } from "@/lib/apiError";
import { getViewerId } from "@/lib/auth";
import { hiddenIds } from "@/lib/secret";
import { readSocial } from "@/lib/social";
import type { CategoryWithCount } from "@/app/_types/Category";

export const dynamic = "force-dynamic"; // 毎回 DB から最新を取得する

// [GET] /api/categories カテゴリの一覧
export const GET = async () => {
  try {
    // 見せてはいけない記事は数えない。そこでしか使っていないタグは、名前も出さない
    const hidden = hiddenIds(await readSocial(), await getViewerId());
    const visible = { postId: { notIn: hidden } };
    const rows = await prisma.category.findMany({
      select: {
        id: true,
        name: true,
        _count: { select: { posts: { where: visible } } },
      },
      where: { OR: [{ posts: { none: {} } }, { posts: { some: visible } }] },
      orderBy: { createdAt: "desc" },
    });
    const categories: CategoryWithCount[] = rows.map((c) => ({
      id: c.id,
      name: c.name,
      postCount: c._count.posts,
    }));
    return NextResponse.json(categories);
  } catch (e) {
    console.error(e);
    return errorResponse("カテゴリの取得に失敗しました", 500);
  }
};
