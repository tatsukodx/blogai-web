import { NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { errorResponse, readJson } from "@/lib/apiError";
import { denyUnlessCanSee, getViewerId } from "@/lib/auth";
import { idsForPost, parseReaction, react, toReactions } from "@/lib/reactions";
import { readSocial, updateSocial } from "@/lib/social";
import { findSticker } from "@/lib/stickers";

type Context = { params: Promise<{ id: string }> };

// [POST] /api/posts/[id]/like 記事にリアクションする。sticker が null なら外す
export const POST = async (req: Request, { params }: Context) => {
  const { id } = await params;
  const denied = await denyUnlessCanSee(id);
  if (denied) return denied;
  const sticker = parseReaction(await readJson(req));
  if (sticker === undefined) {
    return errorResponse("リクエストの形式が正しくありません", 400);
  }
  const viewerId = await getViewerId();
  try {
    if (!(await prisma.post.count({ where: { id } }))) {
      return errorResponse("投稿記事が見つかりませんでした", 404);
    }
    if (sticker && !findSticker(await readSocial(), sticker)) {
      return errorResponse("そのステッカーは、もう消されています", 404);
    }
    const reactions = await updateSocial((social) => {
      const { likes, choices } = react(
        {
          likes: social.likes[id] ?? [],
          choices: social.reactions[id] ?? {},
        },
        viewerId,
        sticker,
      );
      social.likes[id] = likes;
      social.reactions[id] = choices;
      const aiIds = idsForPost(social, choices);
      return toReactions(social, id, likes, choices, viewerId, aiIds);
    });
    return NextResponse.json(reactions);
  } catch (e) {
    console.error(e);
    return errorResponse("リアクションに失敗しました", 500);
  }
};
