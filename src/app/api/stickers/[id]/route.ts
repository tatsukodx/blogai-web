import { NextResponse } from "next/server";
import { errorResponse } from "@/lib/apiError";
import { getViewerId } from "@/lib/auth";
import { imageResponse } from "@/lib/imageFile";
import { updateSocial } from "@/lib/social";
import { listStickers, stickerFolder } from "@/lib/stickers";

type Context = { params: Promise<{ id: string }> };

// [GET] /api/stickers/[id] 登録されたステッカーの画像
export const GET = async (_req: Request, { params }: Context) => {
  const image = await stickerFolder.read((await params).id);
  return image
    ? imageResponse(image)
    : errorResponse("ステッカーが見つかりませんでした", 404);
};

// [DELETE] /api/stickers/[id] 消す。友達は自分が登録したものだけ
export const DELETE = async (_req: Request, { params }: Context) => {
  const { id } = await params;
  try {
    const viewerId = await getViewerId();
    const list = await updateSocial((social) => {
      const target = listStickers(social, viewerId).find((s) => s.id === id);
      if (!target?.canDelete) return null;
      social.stickers = social.stickers.filter((s) => s.id !== id);
      return listStickers(social, viewerId);
    });
    if (!list) return errorResponse("ステッカーが見つかりませんでした", 404);
    await stickerFolder.remove(id);
    return NextResponse.json(list);
  } catch (e) {
    console.error(e);
    return errorResponse("ステッカーの削除に失敗しました", 500);
  }
};
