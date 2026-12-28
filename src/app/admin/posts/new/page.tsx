"use client";
import { Suspense } from "react";
import { useRouter, useSearchParams } from "next/navigation";
import PostForm from "@/app/_components/PostForm";
import QuoteCard from "@/app/_components/QuoteCard";
import { ErrorMessage, Loading } from "@/app/_components/Status";
import type { Quote } from "@/app/_types/Post";
import { apiFetch } from "@/app/_utils/apiClient";
import { quoteApi } from "@/app/_utils/quoteQuery";
import { useApi } from "@/app/_utils/useApi";
import type { PostInput } from "@/lib/validators";

const emptyPost: PostInput = {
  title: "",
  content: "",
  coverImageURL: "",
};

// 引用するものを、フォームの上に見せる
const QuotePreview: React.FC<{ url: string }> = ({ url }) => {
  const { data: quote, error } = useApi<Quote>(url);
  if (error) return <ErrorMessage message={error} />;
  if (!quote) return <Loading />;
  return <QuoteCard quote={quote} />;
};

const NewPost: React.FC = () => {
  const router = useRouter();
  const params = useSearchParams();
  const quoteUrl = quoteApi(params);

  const createPost = async (input: PostInput) => {
    const post = await apiFetch<{ id: string }>("/api/admin/posts", "POST", {
      ...input,
      ...(quoteUrl && {
        quoteId: params.get("quote"),
        quoteCommentId: params.get("comment"),
      }),
    });
    router.push(`/posts/${post.id}`); // 作った記事のページへ移動
  };

  return (
    <main>
      <h1 className="mb-4 text-2xl font-bold">
        {quoteUrl ? "引用して書く" : "投稿記事の新規作成"}
      </h1>
      {quoteUrl && (
        <div className="mb-5">
          <QuotePreview url={quoteUrl} />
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
