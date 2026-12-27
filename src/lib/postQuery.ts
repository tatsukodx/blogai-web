import type { Quote } from "@/app/_types/Post";
import { splitLastHashtags, findHashtags } from "@/lib/hashtags";
import { replaceImages } from "@/lib/postImages";
import { prisma } from "@/lib/prisma";
import { toAuthor, withSocial, type Social } from "@/lib/social";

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

// 引用の枠に出す、本文の書き出し (画像・タグ・最後の # は除く)
const toExcerpt = (content: string) =>
  splitLastHashtags(content, findHashtags(content))
    .replace(/<[^>]*>/g, " ")
    .replace(/\s+/g, " ")
    .trim()
    .slice(0, 120);
const excerptOf = (content: string) =>
  toExcerpt(replaceImages(content, () => " "));

// 記事が引用している、元の記事をまとめて取ってくる
const loadQuotes = async (rows: PostRow[], social: Social) => {
  const ids = [...new Set(rows.flatMap((r) => social.quotes[r.id] ?? []))];
  const found =
    ids.length > 0
      ? await prisma.post.findMany({
          where: { id: { in: ids } },
          select: { id: true, title: true, content: true },
        })
      : [];
  return new Map(
    found.map(({ id, title, content }): [string, Quote] => [
      id,
      {
        id,
        title,
        excerpt: excerptOf(content),
        author: toAuthor(social, social.authors[id]),
      },
    ]),
  );
};

// DB の形 (中間テーブル入り) を、画面で使いやすい Post 型に変換する
export const toPosts = async (
  rows: PostRow[],
  social: Social,
  viewerId: string,
) => {
  const quotes = await loadQuotes(rows, social);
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
        quote: quotes.get(social.quotes[row.id]) ?? null,
      },
      viewerId,
    ),
  );
};
