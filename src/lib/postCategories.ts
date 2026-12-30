import { prisma } from "@/lib/prisma";
import { findHashtags } from "@/lib/hashtags";

// 本文の「#」をカテゴリとして登録し、記事に紐づける形で返す
export const linksFromContent = async (content: string) => {
  const categories = await Promise.all(
    findHashtags(content).map((name) =>
      prisma.category.upsert({
        where: { name },
        update: {},
        create: { name },
      }),
    ),
  );
  return categories.map(({ id }) => ({ categoryId: id }));
};

// 記事に付いていたカテゴリのID
export const categoryIdsOf = async (postId: string) => {
  const rows = await prisma.category.findMany({
    select: { id: true },
    where: { posts: { some: { postId } } },
  });
  return rows.map(({ id }) => id);
};

// もうどの記事にも付いていないものを消す。シークレット投稿でだけ使ったタグの名前が、一覧に残らないようにする
export const removeUnusedCategories = (ids: string[]) =>
  prisma.category.deleteMany({
    where: { id: { in: ids }, posts: { none: {} } },
  });
