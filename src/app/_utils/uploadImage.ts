import { stickerLimits, type StickerItem } from "@/app/_types/Sticker";

const maxSide = 1600; // 長いほうの辺の上限 (px)
const stickerSide = 320;
const maxGifBytes = 3.5 * 1024 * 1024; // 1コマ目の画像と合わせて 4MB まで

const toBlob = (canvas: HTMLCanvasElement, type: string) =>
  new Promise<Blob | null>((resolve) => canvas.toBlob(resolve, type, 0.85));

// 写真はそのままだと重いので、小さくしてから送る。GIF を渡すと、1コマ目の静止画になる
const shrink = async (
  file: File,
  side: number,
  fallbackType: string, // WebP を作れないブラウザで使う形式
): Promise<Blob> => {
  const bitmap = await createImageBitmap(file);
  const scale = Math.min(1, side / Math.max(bitmap.width, bitmap.height));
  const canvas = document.createElement("canvas");
  canvas.width = Math.max(1, Math.round(bitmap.width * scale));
  canvas.height = Math.max(1, Math.round(bitmap.height * scale));
  canvas.getContext("2d")?.drawImage(bitmap, 0, 0, canvas.width, canvas.height);
  bitmap.close();
  let blob = await toBlob(canvas, "image/webp");
  if (blob?.type !== "image/webp") blob = await toBlob(canvas, fallbackType);
  if (!blob) throw new Error("画像を変換できませんでした");
  return blob;
};

const cannotRead = (file: File) => () => {
  throw new Error(
    `「${file.name}」は読み込めませんでした。JPEG・PNG・GIF の画像を選んでください。`,
  );
};

const isGif = (file: File) => file.type === "image/gif";

const send = async <T>(url: string, body: Blob | FormData): Promise<T> => {
  const response = await fetch(url, { method: "POST", body });
  const data = await response.json().catch(() => null);
  if (!response.ok) {
    throw new Error(data?.error ?? "画像の保存に失敗しました");
  }
  return data as T;
};

// 選んだ画像をサーバーに保存して、表示用のURLを返す
export const uploadImage = async (file: File): Promise<string> => {
  const small = await shrink(file, maxSide, "image/jpeg").catch(
    cannotRead(file),
  );
  let body: Blob | FormData = small;
  if (isGif(file)) {
    if (file.size > maxGifBytes) {
      throw new Error("GIFが大きすぎます（3.5MBまで）");
    }
    // 動きが消えないよう、GIFはそのまま送る。AIは GIF を読めないので、静止画も付ける
    body = new FormData();
    body.append("image", file);
    body.append("still", small);
  }
  return (await send<{ url: string }>("/api/admin/images", body)).url;
};

// 選んだ画像を、ステッカーとして登録する
export const uploadSticker = async (file: File, name: string) => {
  if (isGif(file) && file.size > stickerLimits.bytes) {
    throw new Error(
      `GIFが大きすぎます（${stickerLimits.bytes / 1024 / 1024}MBまで）`,
    );
  }
  // 透明な部分を残すため、JPEG にはしない
  const body = isGif(file)
    ? file
    : await shrink(file, stickerSide, "image/png").catch(cannotRead(file));
  return send<{ id: string; stickers: StickerItem[] }>(
    `/api/stickers?name=${encodeURIComponent(name)}`,
    body,
  );
};
