"use client";
import { Suspense } from "react";
import { useRouter, useSearchParams } from "next/navigation";
import DmCard from "@/app/_components/DmCard";
import PostForm from "@/app/_components/PostForm";
import QuoteCard from "@/app/_components/QuoteCard";
import { ErrorMessage, Loading } from "@/app/_components/Status";
import type { PostDm, Quote } from "@/app/_types/Post";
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

// 載せるDMの見本。投稿すると、だれでも読めるようになる
const DmPreview: React.FC<{ userId: string; messages: string }> = (props) => {
  const { userId, messages } = props;
  const { data: dm, error } = useApi<PostDm>(
    `/api/quotes?${new URLSearchParams({ dm: userId, messages })}`,
  );
  if (error) return <ErrorMessage message={error} />;
  if (!dm) return <Loading />;
  return (
    <>
      <DmCard dm={dm} />
      <p className="mt-2 text-sm text-mute">
        「みんなに公開」で投稿すると、このDMはログインしている全員が読めるようになります。
      </p>
    </>
  );
};

const NewPost: React.FC = () => {
  const router = useRouter();
  const params = useSearchParams();
  const quoteUrl = quoteApi(params);
  const dmUserId = params.get("dm");
  const messages = params.get("messages") ?? "";

  const createPost = async (input: PostInput, isSecret: boolean) => {
    const post = await apiFetch<{ id: string }>("/api/admin/posts", "POST", {
      ...input,
      isSecret,
      ...(quoteUrl && {
        quoteId: params.get("quote"),
        ...(params.get("talk")
          ? { quoteTalkIds: params.get("talk")!.split(",") }
          : { quoteCommentId: params.get("comment") }),
      }),
      ...(dmUserId && {
        dm: { userId: dmUserId, messageIds: messages.split(",") },
      }),
    });
    router.push(`/posts/${post.id}`); // 作った記事のページへ移動
  };

  return (
    <main>
      <h1 className="mb-4 text-2xl font-bold">
        {quoteUrl || dmUserId ? "引用して書く" : "投稿記事の新規作成"}
      </h1>
      {quoteUrl && (
        <div className="mb-5">
          <QuotePreview url={quoteUrl} />
        </div>
      )}
      {dmUserId && (
        <div className="mb-5">
          <DmPreview userId={dmUserId} messages={messages} />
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
