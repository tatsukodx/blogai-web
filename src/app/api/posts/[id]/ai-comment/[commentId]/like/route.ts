import { NextResponse } from "next/server";
import { errorResponse } from "@/lib/apiError";
import { getViewerId } from "@/lib/auth";
import { toggleId, updateSocial } from "@/lib/social";

type Context = { params: Promise<{ id: string; commentId: string }> };

// [POST] コメントにいいねする (もう一度送ると取り消す)
export const POST = async (_req: Request, { params }: Context) => {
  const { id, commentId } = await params;
  const viewerId = await getViewerId();
  try {
    const likes = await updateSocial((social) => {
      const comment = social.comments[id]?.find((c) => c.id === commentId);
      if (!comment) return null;
      comment.likes = toggleId(comment.likes, viewerId);
      return comment.likes;
    });
    if (!likes) return errorResponse("コメントが見つかりませんでした", 404);
    return NextResponse.json({
      liked: likes.includes(viewerId),
      likeCount: likes.length,
    });
  } catch (e) {
    console.error(e);
    return errorResponse("いいねに失敗しました", 500);
  }
};
