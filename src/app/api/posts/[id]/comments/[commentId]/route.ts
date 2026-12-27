import { NextResponse } from "next/server";
import { errorResponse } from "@/lib/apiError";
import { getViewerId } from "@/lib/auth";
import { canDelete, toComments, updateSocial } from "@/lib/social";

type Context = { params: Promise<{ id: string; commentId: string }> };

// [DELETE] コメントを消す。友達は自分のコメントだけ、管理人はどれでも消せる
export const DELETE = async (_req: Request, { params }: Context) => {
  const { id, commentId } = await params;
  const viewerId = await getViewerId();
  try {
    const comments = await updateSocial((social) => {
      const list = social.comments[id] ?? [];
      const target = list.find((c) => c.id === commentId);
      if (!target || !canDelete(target, viewerId)) return null;
      social.comments[id] = list.filter((c) => c !== target);
      return toComments(social, id, viewerId);
    });
    if (!comments) return errorResponse("コメントが見つかりませんでした", 404);
    return NextResponse.json(comments);
  } catch (e) {
    console.error(e);
    return errorResponse("コメントの削除に失敗しました", 500);
  }
};
