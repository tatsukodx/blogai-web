"use client";
import { Suspense, useState } from "react";
import Link from "next/link";
import { useParams, useRouter } from "next/navigation";
import type { Post } from "@/app/_types/Post";
import AuthorLine from "@/app/_components/AuthorLine";
import BackToQuote from "@/app/_components/BackToQuote";
import CategoryBadge from "@/app/_components/CategoryBadge";
import Comments from "@/app/_components/Comments";
import CoverImage from "@/app/_components/CoverImage";
import DmCard from "@/app/_components/DmCard";
import DeleteButton from "@/app/_components/DeleteButton";
import PostContent, { splitContent } from "@/app/_components/PostContent";
import QuoteCard from "@/app/_components/QuoteCard";
import ReactionBar from "@/app/_components/ReactionBar";
import { ErrorMessage, Loading } from "@/app/_components/Status";
import { quoteQuery } from "@/app/_utils/quoteQuery";
import { useApi } from "@/app/_utils/useApi";

const Page: React.FC = () => {
  const { id } = useParams<{ id: string }>();
  const { data: post, setData, error } = useApi<Post>(`/api/posts/${id}`, true);

  const router = useRouter();
  const [deleteError, setDeleteError] = useState<string | null>(null);

  if (error) return <ErrorMessage message={error} />;
  if (!post) return <Loading />;

  const { otherTags } = splitContent(post);

  return (
    <main>
      <Suspense>
        <BackToQuote />
      </Suspense>
      <article className="space-y-3">
        <AuthorLine
          author={post.author}
          createdAt={post.createdAt}
          byGemma={post.byGemma}
          isSecret={post.isSecret}
        />
        <h1 className="text-2xl font-bold break-words">{post.title}</h1>
        {post.coverImageURL && (
          <CoverImage
            url={post.coverImageURL}
            alt=""
            isMade={post.isCoverMade}
          />
        )}
        <PostContent
          post={post}
          isFull
          className="leading-relaxed break-words whitespace-pre-wrap"
        />
        {post.quote && (
          <QuoteCard quote={post.quote} from={`/posts/${post.id}`} />
        )}
        {post.dm && <DmCard dm={post.dm} />}
        {otherTags.length > 0 && (
          <div className="flex flex-wrap gap-1.5">
            {otherTags.map((name) => (
              <CategoryBadge key={name} name={name} />
            ))}
          </div>
        )}
        {post.author.isAi && (
          <p className="text-sm text-mute">
            この記事はAIが書きました。内容が正しいとは限りません。
          </p>
        )}
        <div className="flex flex-wrap items-center gap-x-1 border-y border-line py-2">
          <ReactionBar
            url={`/api/posts/${post.id}/like`}
            reactions={post.reactions}
            onChange={(reactions) =>
              setData((prev) => (prev ? { ...prev, reactions } : prev))
            }
          />
          <div className="ml-auto flex shrink-0">
            <Link
              href={`/dm?${quoteQuery(post.id)}`}
              className="rounded-full px-2.5 py-1 text-sm whitespace-nowrap text-mute hover:bg-line hover:text-fog"
            >
              DM
            </Link>
            {!post.isSecret && (
              <Link
                href={`/admin/posts/new?${quoteQuery(post.id)}`}
                className="rounded-full px-2.5 py-1 text-sm whitespace-nowrap text-mute hover:bg-line hover:text-fog"
              >
                引用
              </Link>
            )}
            {post.canEdit && (
              <Link
                href={`/admin/posts/${post.id}`}
                className="rounded-full px-2.5 py-1 text-sm whitespace-nowrap text-mute hover:bg-line hover:text-fog"
              >
                編集
              </Link>
            )}
            {post.canEdit && (
              <DeleteButton
                url={`/api/admin/posts/${post.id}`}
                confirmMessage={`記事「${post.title}」を削除しますか？\nコメントも一緒に消えます。`}
                onDeleted={() => router.push("/")}
                onError={setDeleteError}
                className="cursor-pointer rounded-full px-2.5 py-1 text-sm whitespace-nowrap text-red-300 hover:bg-red-400/10 disabled:opacity-50"
              />
            )}
          </div>
        </div>
      </article>
      <ErrorMessage message={deleteError} />
      <Comments
        key={post.id}
        postId={post.id}
        isMine={post.canEdit}
        isSecret={post.isSecret}
      />
    </main>
  );
};

export default Page;
