import { NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { denyUnlessCanSee, getViewerId } from "@/lib/auth";
import { errorResponse } from "@/lib/apiError";
import { postSelect, toPosts } from "@/lib/postQuery";
import { readSocial } from "@/lib/social";

type Context = { params: Promise<{ id: string }> };

// [GET] /api/posts/[id] 投稿記事を1件取得
export const GET = async (_req: Request, { params }: Context) => {
  const { id } = await params;
  const denied = await denyUnlessCanSee(id);
  if (denied) return denied;
  try {
    const row = await prisma.post.findUnique({
      where: { id },
      select: postSelect,
    });
    if (!row) return errorResponse("投稿記事が見つかりませんでした", 404);
    const [post] = await toPosts(
      [row],
      await readSocial(),
      await getViewerId(),
    );
    return NextResponse.json(post);
  } catch (e) {
    console.error(e);
    return errorResponse("投稿記事の取得に失敗しました", 500);
  }
};
