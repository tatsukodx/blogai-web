// 検索しやすいように、文字の種類のちがいをなくす
// 全角と半角、大文字と小文字、ひらがなとカタカナを同じものとして扱う
export const searchText = (text: string): string =>
  text
    .normalize("NFKC")
    .toLowerCase()
    .replace(/[ァ-ヶ]/g, (c) => String.fromCharCode(c.charCodeAt(0) - 0x60));

export const searchLimit = 50; // 探す言葉の長さ

// 空白で区切った言葉。全部に合うものを探す
export const toWords = (text: string): string[] =>
  text.slice(0, searchLimit).split(/\s+/).filter(Boolean).slice(0, 5);

// 空白で区切った言葉が、全部入っているかを調べる
export const isMatch = (query: string, texts: string[]): boolean => {
  const target = searchText(texts.join("\n"));
  return toWords(query).every((word) => target.includes(searchText(word)));
};

const shift = (text: string, from: RegExp, by: number) =>
  text.replace(from, (c) => String.fromCharCode(c.charCodeAt(0) + by));

// ひらがなで書いた言葉と、カタカナで書いた言葉。データベースで探すときに両方を使う
export const kanaForms = (word: string): string[] => [
  ...new Set([
    word,
    shift(word, /[ァ-ヶ]/g, -0x60),
    shift(word, /[ぁ-ゖ]/g, 0x60),
  ]),
];
