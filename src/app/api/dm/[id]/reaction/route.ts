import { NextResponse } from "next/server";
import { errorResponse, readJson } from "@/lib/apiError";
import { getViewerId } from "@/lib/auth";
import { parseReaction, toDmReactions } from "@/lib/reactions";
import { readSocial, updateSocial } from "@/lib/social";
import { findSticker } from "@/lib/stickers";

type Context = { params: Promise<{ id: string }> };

// [POST] /api/dm/[id]/reaction DMの吹き出し (messageId) にリアクションする
// 付けたことは、次に話すときに相手のAIへ伝わる
export const POST = async (req: Request, { params }: Context) => {
  const { id } = await params;
  const body = (await readJson(req)) as { messageId?: unknown } | null;
  const sticker = parseReaction(body);
  if (sticker === undefined || typeof body?.messageId !== "string") {
    return errorResponse("リクエストの形式が正しくありません", 400);
  }
  const viewerId = await getViewerId();
  try {
    if (sticker && !findSticker(await readSocial(), sticker)) {
      return errorResponse("そのステッカーは、もう消されています", 404);
    }
    const reactions = await updateSocial((social) => {
      const message = social.chats[viewerId]?.[id]?.messages.find(
        (m) => m.id === body.messageId,
      );
      if (!message) return null;
      message.reactions = {
        ...message.reactions,
        mine: sticker ?? undefined,
      };
      return toDmReactions(social, message.reactions, id, viewerId);
    });
    return reactions
      ? NextResponse.json(reactions)
      : errorResponse("メッセージが見つかりませんでした", 404);
  } catch (e) {
    console.error(e);
    return errorResponse("リアクションに失敗しました", 500);
  }
};
