// 検索しやすいように、文字の種類のちがいをなくす
// 全角と半角、大文字と小文字、ひらがなとカタカナを同じものとして扱う
export const searchText = (text: string): string =>
  text
    .normalize("NFKC")
    .toLowerCase()
    .replace(/[ァ-ヶ]/g, (c) => String.fromCharCode(c.charCodeAt(0) - 0x60));
