import { NextResponse } from "next/server";
import { stickerLimits } from "@/app/_types/Sticker";
import { errorResponse } from "@/lib/apiError";
import { denyIfTooManyStickers, getViewerId } from "@/lib/auth";
import { readSocial, updateSocial } from "@/lib/social";
import { listStickers, stickerFolder } from "@/lib/stickers";

export const dynamic = "force-dynamic";

const megabytes = stickerLimits.bytes / 1024 / 1024;

// [GET] /api/stickers 使えるステッカーの一覧
export const GET = async () => {
  try {
    return NextResponse.json(
      listStickers(await readSocial(), await getViewerId()),
    );
  } catch (e) {
    console.error(e);
    return errorResponse("ステッカーの取得に失敗しました", 500);
  }
};

// [POST] /api/stickers?name=名前 画像かGIFを、みんなで使えるステッカーとして登録する
export const POST = async (req: Request) => {
  const denied = await denyIfTooManyStickers();
  if (denied) return denied;
  // 記事の本文に [ステッカー: 名前] の形で書くので、記号は除く
  const name = (new URL(req.url).searchParams.get("name") ?? "")
    .replace(/[[\]()<>"\s]+/g, " ")
    .trim();
  if (!name || name.length > stickerLimits.name) {
    return errorResponse(
      `名前は1文字以上${stickerLimits.name}文字以内で入力してください。`,
      400,
    );
  }
  const tooBig = () =>
    errorResponse(`画像が大きすぎます（${megabytes}MBまで）`, 413);
  if (Number(req.headers.get("content-length")) > stickerLimits.bytes) {
    return tooBig();
  }
  const overMessage = `登録できるのは、みんなで${stickerLimits.count}個までです。使わないものを消してください`;
  try {
    const viewerId = await getViewerId();
    if ((await readSocial()).stickers.length >= stickerLimits.count) {
      return errorResponse(overMessage, 400);
    }
    const data = Buffer.from(await req.arrayBuffer());
    if (data.length > stickerLimits.bytes) return tooBig();
    const id = crypto.randomUUID();
    if (!(await stickerFolder.save(id, data))) {
      return errorResponse("画像として読み取れませんでした", 400);
    }
    const list = await updateSocial((social) => {
      if (social.stickers.length >= stickerLimits.count) return null;
      social.stickers.push({ id, name, createdBy: viewerId });
      return listStickers(social, viewerId);
    });
    if (!list) {
      await stickerFolder.remove(id);
      return errorResponse(overMessage, 400);
    }
    return NextResponse.json({ id, stickers: list });
  } catch (e) {
    console.error(e);
    return errorResponse("ステッカーの登録に失敗しました", 500);
  }
};
