"use client";
import { Suspense } from "react";
import { useRouter, useSearchParams } from "next/navigation";
import type { CategoryWithCount } from "@/app/_types/Category";
import type { Post } from "@/app/_types/Post";
import Aquarium from "@/app/_components/Aquarium";
import PostList from "@/app/_components/PostList";
import ViewSwitch from "@/app/_components/ViewSwitch";
import { Loading } from "@/app/_components/Status";
import { hashtagHref } from "@/lib/hashtags";
import { useApi } from "@/app/_utils/useApi";
import { usePosts } from "@/app/_utils/usePosts";

const maxTags = 60;

const Home: React.FC = () => {
  const router = useRouter();
  const tag = useSearchParams().get("tag") ?? ""; // 空文字は「すべて」
  const { posts, hasMore, error, loadMore } = usePosts({ tag });
  const { data: latest } = useApi<Post[]>("/api/posts?limit=1", true, true);
  const { data: categories } = useApi<CategoryWithCount[]>(
    "/api/categories",
    false,
    true,
  );

  // 絞り込みに出すハッシュタグ。よく使われている順
  const tags = [
    ...new Set([
      ...(tag ? [tag] : []),
      ...(categories ?? [])
        .filter((c) => c.postCount > 0)
        .sort((a, b) => b.postCount - a.postCount)
        .slice(0, maxTags)
        .map((c) => c.name),
    ]),
  ];

  return (
    <main>
      <Aquarium posts={latest} />
      <div className="mb-4 flex justify-center">
        <ViewSwitch current="list" />
      </div>
      <div
        id="posts"
        className="mb-3 flex scroll-mt-18 items-center justify-between gap-3"
      >
        <h1 className="min-w-0 truncate text-2xl font-bold">
          {tag ? `#${tag}` : "みんなの投稿"}
        </h1>
        {tags.length > 0 && (
          <select
            aria-label="ハッシュタグで絞り込む"
            value={tag}
            onChange={(e) =>
              router.replace(
                e.target.value ? hashtagHref(e.target.value) : "/",
                { scroll: false },
              )
            }
            className="max-w-44 rounded-full border border-line bg-panel px-3 py-1.5 text-sm"
          >
            <option value="">すべての投稿</option>
            {tags.map((name) => (
              <option key={name} value={name}>
                #{name}
              </option>
            ))}
          </select>
        )}
      </div>
      <PostList
        posts={posts}
        hasMore={hasMore}
        onMore={loadMore}
        error={error}
        emptyText="記事はまだありません。"
      />
    </main>
  );
};

// URL の ?tag= を読む画面は、Suspense で包む決まりになっている
const Page: React.FC = () => (
  <Suspense fallback={<Loading />}>
    <Home />
  </Suspense>
);

export default Page;
