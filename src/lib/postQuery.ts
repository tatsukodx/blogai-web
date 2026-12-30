import { excerptOf, loadQuotes, quoteOf } from "@/lib/quotes";
import { toPostDm } from "@/lib/dmQuote";
import { withSocial, type Social } from "@/lib/social";

// 投稿記事を取得するときに、どの項目を取り出すか
export const postSelect = {
  id: true,
  title: true,
  content: true,
  coverImageURL: true,
  createdAt: true,
  categories: {
    select: { category: { select: { id: true, name: true } } },
  },
} as const;

type PostRow = {
  id: string;
  title: string;
  content: string;
  coverImageURL: string;
  createdAt: Date;
  categories: { category: { id: string; name: string } }[];
};

// DB の形 (中間テーブル入り) を、画面で使いやすい Post 型に変換する
export const toPosts = async (
  rows: PostRow[],
  social: Social,
  viewerId: string,
) => {
  const toQuote = await loadQuotes(
    rows.flatMap((row) => quoteOf(social, row.id) ?? []),
    social,
    viewerId,
  );
  return rows.map((row) =>
    withSocial(
      social,
      {
        ...row,
        // 以前のAIの記事に付いていた、名前だけの仮画像は表示しない
        coverImageURL: row.coverImageURL.startsWith("https://placehold.jp/60/")
          ? ""
          : row.coverImageURL,
        createdAt: row.createdAt.toISOString(),
        categories: row.categories.map((c) => c.category),
        excerpt: excerptOf(row.content),
        // 元の記事が消されていたら null
        quote: toQuote(quoteOf(social, row.id)),
        dm: toPostDm(social, row.id),
      },
      viewerId,
    ),
  );
};
