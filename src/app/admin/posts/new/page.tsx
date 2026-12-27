"use client";
import { Suspense } from "react";
import { useRouter, useSearchParams } from "next/navigation";
import PostForm from "@/app/_components/PostForm";
import QuoteCard from "@/app/_components/QuoteCard";
import { ErrorMessage, Loading } from "@/app/_components/Status";
import type { Post } from "@/app/_types/Post";
import { apiFetch } from "@/app/_utils/apiClient";
import { useApi } from "@/app/_utils/useApi";
import type { PostInput } from "@/lib/validators";

const emptyPost: PostInput = {
  title: "",
  content: "",
  coverImageURL: "",
};

// 引用する記事を、フォームの上に見せる
const QuotePreview: React.FC<{ id: string }> = ({ id }) => {
  const { data: post, error } = useApi<Post>(`/api/posts/${id}`);
  if (error) return <ErrorMessage message={error} />;
  if (!post) return <Loading />;
  return <QuoteCard quote={post} />;
};

const NewPost: React.FC = () => {
  const router = useRouter();
  const quoteId = useSearchParams().get("quote");

  const createPost = async (input: PostInput) => {
    const post = await apiFetch<{ id: string }>("/api/admin/posts", "POST", {
      ...input,
      ...(quoteId && { quoteId }),
    });
    router.push(`/posts/${post.id}`); // 作った記事のページへ移動
  };

  return (
    <main>
      <h1 className="mb-4 text-2xl font-bold">
        {quoteId ? "引用して書く" : "投稿記事の新規作成"}
      </h1>
      {quoteId && (
        <div className="mb-5">
          <QuotePreview id={quoteId} />
        </div>
      )}
      <PostForm
        initial={emptyPost}
        submitLabel="記事を作成"
        onSubmit={createPost}
      />
    </main>
  );
};

const Page: React.FC = () => (
  <Suspense fallback={<Loading />}>
    <NewPost />
  </Suspense>
);

export default Page;
