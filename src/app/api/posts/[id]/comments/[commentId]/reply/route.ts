import { after, NextResponse } from "next/server";
import { addReplies, continueChat, continueTalk } from "@/lib/addComments";
import { denyUnlessCanSee, getViewerId } from "@/lib/auth";
import { toComments } from "@/lib/social";
import { aiErrorResponse } from "@/lib/apiError";

type Context = { params: Promise<{ id: string; commentId: string }> };

// [POST] 自分のコメントに、AIユーザーから返事をもらう
export const POST = async (_req: Request, { params }: Context) => {
  const { id, commentId } = await params;
  const denied = await denyUnlessCanSee(id);
  if (denied) return denied;
  const viewerId = await getViewerId();
  try {
    const since = new Date().toISOString();
    const social = await addReplies(id, commentId, viewerId);
    // すでに返事があったとき (二重に頼まれたとき) は、続きも増やさない
    const isNew = social.comments[id]?.some(
      (c) => c.replyTo === commentId && c.createdAt >= since,
    );
    if (isNew) {
      after(async () => {
        await continueChat(id, commentId);
        await continueTalk(id, since); // 険悪なら、言い合いになる
      });
    }
    return NextResponse.json(toComments(social, id, viewerId));
  } catch (e) {
    return aiErrorResponse(e, "返事の作成に失敗しました");
  }
};
