// 名前の順 (英数字 → かな → 漢字)。ひらがなとカタカナは区別しない
// 漢字は読みが分からないので、文字の順になる
const collator = new Intl.Collator("ja", { numeric: true });

export const byName = (a: { name: string }, b: { name: string }) =>
  collator.compare(a.name, b.name);
