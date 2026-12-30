import { NextResponse } from "next/server";
import { userLimits } from "@/app/_types/User";
import { aiErrorResponse, errorResponse, readJson } from "@/lib/apiError";
import { getSession, getViewerId, viewerIdOf } from "@/lib/auth";
import {
  addMessages,
  clearChat,
  getChat,
  isUnread,
  newMessage,
  receiveDm,
  toMessageViews,
} from "@/lib/dm";
import { ensureGuest } from "@/lib/guests";
import { isUploadedImage } from "@/lib/postImages";
import { checkQuote } from "@/lib/quotes";
import { readSocial, toAuthor, updateSocial } from "@/lib/social";
import { findSticker } from "@/lib/stickers";

export const dynamic = "force-dynamic";

type Context = { params: Promise<{ id: string }> };

// どの操作も、ログインしている本人のやりとりだけを扱う

// [GET] /api/dm/[id] このユーザーとのやりとり
export const GET = async (_req: Request, { params }: Context) => {
  const { id } = await params;
  try {
    const viewerId = await getViewerId();
    const social = await readSocial();
    if (!social.users.some((u) => u.id === id)) {
      return errorResponse("ユーザーが見つかりませんでした", 404);
    }
    const chat = getChat(social, viewerId, id);
    return NextResponse.json({
      user: toAuthor(social, id),
      messages: await toMessageViews(chat.messages, social, viewerId, id),
      isUnread: isUnread(chat),
    });
  } catch (e) {
    console.error(e);
    return errorResponse("DMの取得に失敗しました", 500);
  }
};

// [POST] /api/dm/[id] メッセージ (文字・画像・引用) を送って、返事をもらう
// 何も付けずに送ると、返事だけをもう一度頼む (前に失敗したとき用)
export const POST = async (req: Request, { params }: Context) => {
  const { id } = await params;
  const body = (await readJson(req)) as {
    text?: unknown;
    image?: unknown;
    sticker?: unknown;
    quoteId?: unknown;
    quoteCommentId?: unknown;
  } | null;
  const text = typeof body?.text === "string" ? body.text.trim() : "";
  const image = typeof body?.image === "string" ? body.image : undefined;
  const sticker = typeof body?.sticker === "string" ? body.sticker : undefined;
  if (text.length > userLimits.message) {
    return errorResponse(
      `メッセージは${userLimits.message}文字以内で入力してください。`,
      400,
    );
  }
  if (image !== undefined && !isUploadedImage(image)) {
    return errorResponse("画像を読み取れませんでした", 400);
  }
  const session = await getSession();
  if (!session) return errorResponse("ログインし直してください", 401);
  const viewerId = viewerIdOf(session);
  try {
    await ensureGuest(session);
    const hasQuote = body?.quoteId !== undefined;
    const quote = hasQuote
      ? await checkQuote(
          await readSocial(),
          body.quoteId,
          body.quoteCommentId,
          viewerId,
          true,
        )
      : null;
    if (hasQuote && !quote) {
      return errorResponse("引用するものが見つかりません", 404);
    }
    if (sticker && !findSticker(await readSocial(), sticker)) {
      return errorResponse("そのステッカーは、もう消されています", 404);
    }
    // 返事に失敗しても消えないよう、自分のメッセージを先に保存する
    const history = await addMessages(
      viewerId,
      id,
      text || image || sticker || quote
        ? [
            newMessage({
              isMine: true,
              text,
              ...(image && { image }),
              ...(sticker && { sticker }),
              ...(quote && { quote }),
            }),
          ]
        : [],
    );
    if (!history) return errorResponse("ユーザーが見つかりませんでした", 404);
    if (!history.at(-1)?.isMine) {
      return errorResponse("返事を待っているメッセージがありません", 400);
    }
    const messages = await receiveDm(viewerId, id, false);
    return NextResponse.json({
      messages: await toMessageViews(
        messages ?? [],
        await readSocial(),
        viewerId,
        id,
      ),
    });
  } catch (e) {
    return aiErrorResponse(e, "返事の作成に失敗しました");
  }
};

// [PUT] /api/dm/[id] ここまで読んだことにする
export const PUT = async (_req: Request, { params }: Context) => {
  const { id } = await params;
  try {
    const viewerId = await getViewerId();
    await updateSocial((social) => {
      const chat = social.chats[viewerId]?.[id];
      if (chat) chat.readAt = new Date().toISOString();
    });
    return NextResponse.json({ msg: "既読にしました" });
  } catch (e) {
    console.error(e);
    return errorResponse("既読にできませんでした", 500);
  }
};

// [DELETE] /api/dm/[id] やりとりを全部消す
export const DELETE = async (_req: Request, { params }: Context) => {
  const { id } = await params;
  try {
    await clearChat(await getViewerId(), id);
    return NextResponse.json({ msg: "DMを削除しました。" });
  } catch (e) {
    console.error(e);
    return errorResponse("DMの削除に失敗しました", 500);
  }
};
