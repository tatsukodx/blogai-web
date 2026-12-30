"use client";
import { useState } from "react";
import Link from "next/link";
import dayjs from "dayjs";
import { SecretBadge } from "@/app/_components/AuthorLine";
import CategoryBadge from "@/app/_components/CategoryBadge";
import DeleteButton from "@/app/_components/DeleteButton";
import LoadMore from "@/app/_components/LoadMore";
import { ErrorMessage, Loading } from "@/app/_components/Status";
import { primaryButton, subButton } from "@/app/_components/styles";
import { usePosts } from "@/app/_utils/usePosts";

const Page: React.FC = () => {
  const { posts, hasMore, error, loadMore, remove } = usePosts();
  const [deleteError, setDeleteError] = useState<string | null>(null);

  return (
    <main>
      <div className="mb-4 flex items-center justify-between gap-3">
        <h1 className="text-2xl font-bold">投稿記事の管理</h1>
        <Link href="/admin/posts/new" className={primaryButton}>
          新規作成
        </Link>
      </div>

      <ErrorMessage message={error ?? deleteError} />
      {!posts && !error && <Loading />}
      {posts?.length === 0 && (
        <p className="text-mute">記事はまだありません。</p>
      )}

      <ul className="divide-y divide-line">
        {posts?.map((post) => (
          <li
            key={post.id}
            className="flex flex-col gap-3 py-4 sm:flex-row sm:items-center sm:justify-between"
          >
            <div className="min-w-0">
              <Link
                href={`/posts/${post.id}`}
                className="font-bold break-words hover:underline"
              >
                {post.isSecret && <SecretBadge />} {post.title}
              </Link>
              <div className="mt-1 flex flex-wrap items-center gap-1.5 text-sm text-mute">
                <span className="mr-1">
                  {dayjs(post.createdAt).format("YYYY-MM-DD")}
                </span>
                {post.categories.map((c) => (
                  <CategoryBadge key={c.id} name={c.name} />
                ))}
              </div>
            </div>
            <div className="flex shrink-0 gap-2">
              <Link href={`/admin/posts/${post.id}`} className={subButton}>
                編集
              </Link>
              <DeleteButton
                url={`/api/admin/posts/${post.id}`}
                confirmMessage={`記事「${post.title}」を削除しますか？`}
                onDeleted={() => {
                  setDeleteError(null);
                  remove(post.id);
                }}
                onError={setDeleteError}
              />
            </div>
          </li>
        ))}
      </ul>
      <LoadMore hasMore={hasMore} onMore={loadMore} />
    </main>
  );
};

export default Page;
