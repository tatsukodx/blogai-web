"use client";
import PostList from "@/app/_components/PostList";
import { usePosts } from "@/app/_utils/usePosts";

// プロフィールの下に出す、その人が書いた記事の一覧
const UserPosts: React.FC<{ authorId: string }> = ({ authorId }) => {
  const { posts, hasMore, error, loadMore } = usePosts({ author: authorId });
  return (
    <>
      <h2 className="mt-6 mb-3 text-lg font-bold">投稿</h2>
      <PostList
        posts={posts}
        hasMore={hasMore}
        onMore={loadMore}
        error={error}
        emptyText="まだ投稿がありません。"
      />
    </>
  );
};

export default UserPosts;
