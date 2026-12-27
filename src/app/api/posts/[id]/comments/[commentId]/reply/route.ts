import { NextResponse } from "next/server";
import { addReplies } from "@/lib/addComments";
import { getViewerId } from "@/lib/auth";
import { toComments } from "@/lib/social";
import { aiErrorResponse } from "@/lib/apiError";

type Context = { params: Promise<{ id: string; commentId: string }> };

// [POST] 自分のコメントに、AIユーザーから返事をもらう
export const POST = async (_req: Request, { params }: Context) => {
  const { id, commentId } = await params;
  const viewerId = await getViewerId();
  try {
    return NextResponse.json(
      toComments(await addReplies(id, commentId, viewerId), id, viewerId),
    );
  } catch (e) {
    return aiErrorResponse(e, "返事の作成に失敗しました");
  }
};
