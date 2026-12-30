// 画面に出すステッカー
export type StickerView = { id: string; name: string; url: string };
// 選ぶ画面に並べるとき。canDelete は、見ている人が消せるか
export type StickerItem = StickerView & { canDelete: boolean };

// リアクションに付いた1種類のステッカーと、その数
export type ReactionView = {
  sticker: StickerView;
  count: number;
  names: string[]; // 付けた人の名前 (10人まで)
  isMine: boolean; // 自分もこれを付けているか
};

export const stickerLimits = {
  count: 200, // みんなで登録できる数
  name: 12,
  bytes: 2 * 1024 * 1024, // GIF 1枚の大きさ
};
