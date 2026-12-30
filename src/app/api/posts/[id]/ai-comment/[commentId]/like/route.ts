import { NextResponse } from "next/server";
import { errorResponse, readJson } from "@/lib/apiError";
import { denyUnlessCanSee, getViewerId } from "@/lib/auth";
import {
  idsForComment,
  parseReaction,
  react,
  toReactions,
} from "@/lib/reactions";
import { readSocial, updateSocial } from "@/lib/social";
import { findSticker } from "@/lib/stickers";

type Context = { params: Promise<{ id: string; commentId: string }> };

// [POST] コメントにリアクションする。sticker が null なら外す
export const POST = async (req: Request, { params }: Context) => {
  const { id, commentId } = await params;
  const denied = await denyUnlessCanSee(id);
  if (denied) return denied;
  const sticker = parseReaction(await readJson(req));
  if (sticker === undefined) {
    return errorResponse("リクエストの形式が正しくありません", 400);
  }
  const viewerId = await getViewerId();
  try {
    if (sticker && !findSticker(await readSocial(), sticker)) {
      return errorResponse("そのステッカーは、もう消されています", 404);
    }
    const reactions = await updateSocial((social) => {
      const comment = social.comments[id]?.find((c) => c.id === commentId);
      if (!comment) return null;
      const { likes, choices } = react(
        { likes: comment.likes, choices: comment.reactions ?? {} },
        viewerId,
        sticker,
      );
      comment.likes = likes;
      comment.reactions = choices;
      const aiIds = idsForComment(comment.isHeated);
      return toReactions(social, commentId, likes, choices, viewerId, aiIds);
    });
    return reactions
      ? NextResponse.json(reactions)
      : errorResponse("コメントが見つかりませんでした", 404);
  } catch (e) {
    console.error(e);
    return errorResponse("リアクションに失敗しました", 500);
  }
};
