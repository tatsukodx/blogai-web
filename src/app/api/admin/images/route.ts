import { NextResponse } from "next/server";
import { denyIfTooMany } from "@/lib/auth";
import { errorResponse } from "@/lib/apiError";
import { postImageFolder, saveGif } from "@/lib/cleanImages";

const maxBytes = 4 * 1024 * 1024; // 4MB (画面側で小さくしてから送ってくる)

const toBuffer = async (value: FormDataEntryValue | null) =>
  value instanceof Blob ? Buffer.from(await value.arrayBuffer()) : null;

// GIF は、動く元のファイル (image) と、1コマ目の静止画 (still) が一緒に届く
const receiveGif = async (req: Request) => {
  const form = await req.formData();
  const gif = await toBuffer(form.get("image"));
  const still = await toBuffer(form.get("still"));
  if (gif && still && gif.length + still.length > maxBytes) {
    return errorResponse("画像が大きすぎます（4MBまで）", 413);
  }
  const id = crypto.randomUUID();
  if (!gif || !still || !(await saveGif(id, gif, still))) {
    return errorResponse("画像として読み取れませんでした", 400);
  }
  return NextResponse.json({ url: `/api/images/${id}` });
};

// [POST] /api/admin/images 画像ファイルを受け取って保存し、URLを返す
export const POST = async (req: Request) => {
  const denied = await denyIfTooMany("image");
  if (denied) return denied;
  if (Number(req.headers.get("content-length")) > maxBytes) {
    return errorResponse("画像が大きすぎます（4MBまで）", 413);
  }
  try {
    if (req.headers.get("content-type")?.startsWith("multipart/form-data")) {
      return await receiveGif(req);
    }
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
