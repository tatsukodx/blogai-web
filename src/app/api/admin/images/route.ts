import { NextResponse } from "next/server";
import { denyIfTooMany } from "@/lib/auth";
import { errorResponse } from "@/lib/apiError";
import { postImageFolder } from "@/lib/cleanImages";

const maxBytes = 4 * 1024 * 1024; // 4MB (画面側で小さくしてから送ってくる)

// [POST] /api/admin/images 画像ファイルを受け取って保存し、URLを返す
export const POST = async (req: Request) => {
  const denied = await denyIfTooMany("image");
  if (denied) return denied;
  if (Number(req.headers.get("content-length")) > maxBytes) {
    return errorResponse("画像が大きすぎます（4MBまで）", 413);
  }
  try {
    const data = Buffer.from(await req.arrayBuffer());
    if (data.length > maxBytes) {
      return errorResponse("画像が大きすぎます（4MBまで）", 413);
    }
    const id = crypto.randomUUID();
    if (!(await postImageFolder.save(id, data))) {
      return errorResponse("画像として読み取れませんでした", 400);
    }
    return NextResponse.json({ url: `/api/images/${id}` });
  } catch (e) {
    console.error(e);
    return errorResponse("画像の保存に失敗しました", 500);
  }
};
