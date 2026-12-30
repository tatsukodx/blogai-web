"use client";
import { useState } from "react";
import Link from "next/link";
import { FontAwesomeIcon } from "@fortawesome/react-fontawesome";
import { faComment } from "@fortawesome/free-solid-svg-icons";
import type { Post } from "@/app/_types/Post";
import AuthorLine from "@/app/_components/AuthorLine";
import CategoryBadge from "@/app/_components/CategoryBadge";
import CoverImage from "@/app/_components/CoverImage";
import DmCard from "@/app/_components/DmCard";
import PostContent, { splitContent } from "@/app/_components/PostContent";
import QuoteCard from "@/app/_components/QuoteCard";
import ReactionBar from "@/app/_components/ReactionBar";
import type { ReactionView } from "@/app/_types/Sticker";
import { findImages } from "@/lib/postImages";

type Props = {
  post: Post;
  order?: number; // 何番目のカードか (出てくるタイミングをずらす)
};

const PostSummary: React.FC<Props> = (props) => {
  const { post, order = 0 } = props;
  // 自分が押した直後の状態。一覧が新しくなったら、そちらを優先する
  const [mine, setMine] = useState<{
    base: Post;
    reactions: ReactionView[];
  } | null>(null);
  const reactions = mine?.base === post ? mine.reactions : post.reactions;

  // カバー画像が無ければ、本文の最初の画像を見せる
  const thumbnail = post.coverImageURL || findImages(post.content)[0];

  return (
    <article
      className="animate-rise rounded-2xl border border-line bg-panel px-4 pt-4 pb-2 transition hover:-translate-y-0.5 hover:border-mute"
      style={{ animationDelay: `${Math.min(order, 6) * 70}ms` }}
    >
      <AuthorLine
        author={post.author}
        createdAt={post.createdAt}
        byGemma={post.byGemma}
        isSecret={post.isSecret}
      />
      <Link href={`/posts/${post.id}`} className="group mt-3 block">
        <h2 className="text-lg font-bold break-words group-hover:underline">
          {post.title}
        </h2>
        <PostContent
          post={post}
          className="mt-1 line-clamp-3 leading-relaxed break-words text-mute"
        />
        {thumbnail && (
          <div className="mt-3">
            <CoverImage url={thumbnail} alt="" isMade={post.isCoverMade} />
          </div>
        )}
      </Link>
      {post.dm && (
        <div className="mt-3">
          <DmCard dm={post.dm} isShort />
        </div>
      )}
      {post.quote && (
        <div className="mt-3">
          <QuoteCard quote={post.quote} from={`/posts/${post.id}`} isShort />
        </div>
      )}
      <div className="mt-2 -ml-2.5">
        <ReactionBar
          url={`/api/posts/${post.id}/like`}
          reactions={reactions}
          maxShown={3}
          onChange={(next) => setMine({ base: post, reactions: next })}
        >
          <Link
            href={`/posts/${post.id}#comments`}
            aria-label={`コメント ${post.commentCount}件`}
            className="shrink-0 rounded-full px-2.5 py-1 text-sm whitespace-nowrap text-mute hover:bg-line"
          >
            <FontAwesomeIcon icon={faComment} className="mr-1.5 opacity-50" />
            {post.commentCount}
          </Link>
          <span className="ml-auto flex flex-wrap justify-end gap-1.5">
            {splitContent(post).otherTags.map((name) => (
              <CategoryBadge key={name} name={name} />
            ))}
          </span>
        </ReactionBar>
      </div>
    </article>
  );
};

export default PostSummary;
