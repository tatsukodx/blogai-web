import { NextResponse } from "next/server";
import { errorResponse } from "@/lib/apiError";
import { denyUnlessCanSee, getViewerId } from "@/lib/auth";
import { removeUnusedImages } from "@/lib/cleanImages";
import { asPostImages } from "@/lib/commentText";
import { canDelete, toComments, updateSocial } from "@/lib/social";

type Context = { params: Promise<{ id: string; commentId: string }> };

// [DELETE] コメントを消す。友達は自分のコメントだけ、管理人はどれでも消せる
export const DELETE = async (_req: Request, { params }: Context) => {
  const { id, commentId } = await params;
  const denied = await denyUnlessCanSee(id);
  if (denied) return denied;
  const viewerId = await getViewerId();
  try {
    const result = await updateSocial((social) => {
      const list = social.comments[id] ?? [];
      const target = list.find((c) => c.id === commentId);
      if (!target || !canDelete(target, viewerId)) return null;
      social.comments[id] = list.filter((c) => c !== target);
      return { target, comments: toComments(social, id, viewerId) };
    });
    if (!result) return errorResponse("コメントが見つかりませんでした", 404);
    await removeUnusedImages(asPostImages(result.target));
    return NextResponse.json(result.comments);
  } catch (e) {
    console.error(e);
    return errorResponse("コメントの削除に失敗しました", 500);
  }
};
