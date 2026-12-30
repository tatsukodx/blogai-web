import { after, NextResponse } from "next/server";
import { addReplies, continueChat, continueTalk } from "@/lib/addComments";
import { denyUnlessCanSee, getViewerId } from "@/lib/auth";
import { toComments } from "@/lib/social";
import { aiErrorResponse } from "@/lib/apiError";

type Context = { params: Promise<{ id: string; commentId: string }> };

// コメントしてから、この時間が過ぎたら、もう画面を見ていないかもしれないので知らせる
const quietTime = 3 * 60 * 1000;

// [POST] 自分のコメントに、AIユーザーから返事をもらう
export const POST = async (_req: Request, { params }: Context) => {
  const { id, commentId } = await params;
  const denied = await denyUnlessCanSee(id);
  if (denied) return denied;
  const viewerId = await getViewerId();
  try {
    const since = new Date().toISOString();
    // 画面で待っている間に届く返事は、通知しない
    const quiet = { viewerId, until: Date.now() + quietTime };
    const social = await addReplies(id, commentId, viewerId, quiet);
    // すでに返事があったとき (二重に頼まれたとき) は、続きも増やさない
    const isNew = social.comments[id]?.some(
      (c) => c.replyTo === commentId && c.createdAt >= since,
    );
    if (isNew) {
      after(async () => {
        await continueChat(id, commentId, quiet);
        await continueTalk(id, since, quiet); // 険悪なら、言い合いになる
      });
    }
    return NextResponse.json(toComments(social, id, viewerId));
  } catch (e) {
    return aiErrorResponse(e, "返事の作成に失敗しました");
  }
};
