import { after, NextResponse } from "next/server";
import { addReplies, continueTalk } from "@/lib/addComments";
import { getViewerId } from "@/lib/auth";
import { toComments } from "@/lib/social";
import { aiErrorResponse } from "@/lib/apiError";

type Context = { params: Promise<{ id: string; commentId: string }> };

// [POST] 自分のコメントに、AIユーザーから返事をもらう
export const POST = async (_req: Request, { params }: Context) => {
  const { id, commentId } = await params;
  const viewerId = await getViewerId();
  try {
    const since = new Date().toISOString();
    const social = await addReplies(id, commentId, viewerId);
    after(() => continueTalk(id, since)); // 険悪になったら、周りの人も反応する
    return NextResponse.json(toComments(social, id, viewerId));
  } catch (e) {
    return aiErrorResponse(e, "返事の作成に失敗しました");
  }
};
