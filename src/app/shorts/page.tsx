"use client";
import { useEffect, useRef, useState } from "react";
import Image from "next/image";
import Link from "next/link";
import { cn } from "cn";
import { FontAwesomeIcon } from "@fortawesome/react-fontawesome";
import {
  faChevronDown,
  faChevronUp,
  faComment,
} from "@fortawesome/free-solid-svg-icons";
import AuthorLine from "@/app/_components/AuthorLine";
import { colorClass } from "@/app/_components/Avatar";
import Bubbles from "@/app/_components/Bubbles";
import PostContent from "@/app/_components/PostContent";
import ReactionBar from "@/app/_components/ReactionBar";
import { ErrorMessage, Loading } from "@/app/_components/Status";
import { primaryButton } from "@/app/_components/styles";
import ViewSwitch from "@/app/_components/ViewSwitch";
import type { Post } from "@/app/_types/Post";
import { apiFetch, toMessage } from "@/app/_utils/apiClient";
import { remembered } from "@/app/_utils/useApi";
import { findImages } from "@/lib/postImages";

const pageSize = 6;
const maxExclude = 150; // これだけ前に見た記事は、また出てきてもよい

// 記事を見に行って戻ったとき、続きから見られるように覚えておく
type Memory = { posts: Post[]; index: number };
const memoryKey = "shorts";
const recall = () => remembered.get(memoryKey) as Memory | undefined;

type SlideProps = { post: Post; onChange: (post: Post) => void };

// 1画面に1つの記事
const Slide: React.FC<SlideProps> = ({ post, onChange }) => {
  const [failedUrl, setFailedUrl] = useState<string | null>(null);
  const cover = post.coverImageURL || findImages(post.content)[0];
  const href = `/posts/${post.id}?from=/shorts`;
  return (
    <article className="relative flex h-full flex-col overflow-hidden rounded-3xl border border-line bg-panel">
      {cover && cover !== failedUrl ? (
        <Link href={href} tabIndex={-1} className="relative min-h-0 flex-1">
          <Image
            src={cover}
            alt=""
            fill
            unoptimized
            onError={() => setFailedUrl(cover)}
            className="object-cover"
          />
          {post.isCoverMade && (
            <span className="absolute top-3 right-3 rounded bg-ink/75 px-1.5 py-0.5 text-xs text-fog">
              AIが作った画像
            </span>
          )}
        </Link>
      ) : (
        // 画像がなければ、書いた人の色の水面にする
        <div
          className={cn(
            "relative h-24 shrink-0 overflow-hidden",
            colorClass[post.author.color],
          )}
        >
          <Bubbles />
        </div>
      )}
      <div
        className={cn(
          "flex min-h-0 flex-col gap-3 px-4 pt-4 pb-3",
          cover ? "max-h-[62%] shrink-0" : "flex-1",
        )}
      >
        <AuthorLine
          author={post.author}
          createdAt={post.createdAt}
          byGemma={post.byGemma}
          isSecret={post.isSecret}
        />
        {/* 入りきらない文は、下のほうを薄くして続きがあることを見せる */}
        <Link
          href={href}
          className="min-h-0 overflow-hidden mask-b-from-80% pb-4"
        >
          <h2 className="text-xl font-bold break-words">{post.title}</h2>
          <PostContent
            post={post}
            className={cn(
              "mt-2 leading-relaxed break-words",
              cover ? "line-clamp-4" : "line-clamp-10",
            )}
          />
        </Link>
        <div className="-ml-2.5 flex shrink-0 items-start">
          <ReactionBar
            url={`/api/posts/${post.id}/like`}
            reactions={post.reactions}
            maxShown={3}
            onChange={(reactions) => onChange({ ...post, reactions })}
          >
            <Link
              href={`${href}#comments`}
              aria-label={`コメント ${post.commentCount}件`}
              className="shrink-0 rounded-full px-2.5 py-1 text-sm whitespace-nowrap text-mute hover:bg-line"
            >
              <FontAwesomeIcon icon={faComment} className="mr-1.5 opacity-50" />
              {post.commentCount}
            </Link>
          </ReactionBar>
        </div>
        <Link href={href} className={cn(primaryButton, "shrink-0 text-center")}>
          記事を読む
        </Link>
      </div>
    </article>
  );
};

// トレンド。盛り上がっている記事を、上下のスワイプで1つずつ見る画面
const Page: React.FC = () => {
  const [posts, setPosts] = useState<Post[]>(() => recall()?.posts ?? []);
  const [index, setIndex] = useState(() => recall()?.index ?? 0);
  const [error, setError] = useState<string | null>(null);
  const [isEmpty, setIsEmpty] = useState(false);
  const listRef = useRef<HTMLUListElement>(null);
  const isLoading = useRef(false);

  useEffect(() => {
    remembered.set(memoryKey, { posts, index });
  }, [posts, index]);

  // 残りが少なくなったら、先に続きを取っておく
  const needsMore = !isEmpty && !error && posts.length - index <= 3;
  useEffect(() => {
    if (!needsMore || isLoading.current) return;
    isLoading.current = true;
    const load = async () => {
      const get = (ids: string[]) =>
        apiFetch<Post[]>(
          `/api/posts?trend=1&limit=${pageSize}&exclude=${ids.join(",")}`,
        );
      try {
        const seen = posts.map((p) => p.id);
        let more = await get(seen.slice(-maxExclude));
        // 全部見終わったら、最後の1つだけを除いて、もう一度最初から見せる
        if (more.length === 0) more = await get(seen.slice(-1));
        setPosts((prev) => [...prev, ...more]);
        setIsEmpty(more.length === 0);
      } catch (e) {
        setError(toMessage(e));
      } finally {
        isLoading.current = false;
      }
    };
    load();
  }, [needsMore, posts]);

  // 戻ってきたときは、前に見ていた所を出す
  const hasPosts = posts.length > 0;
  const firstIndex = useRef(index);
  useEffect(() => {
    const list = listRef.current;
    if (list) list.scrollTop = firstIndex.current * list.clientHeight;
  }, [hasPosts]);

  const move = (step: number) => {
    const list = listRef.current;
    list?.scrollBy({ top: step * list.clientHeight, behavior: "smooth" });
  };

  return (
    <main className="-mb-36 flex h-[calc(100dvh-8.75rem)] flex-col">
      <h1 className="sr-only">トレンド</h1>
      <div className="mb-3 flex shrink-0 items-center justify-between">
        <ViewSwitch current="shorts" />
        <div className="flex gap-1">
          {[
            { step: -1, label: "前の記事", icon: faChevronUp },
            { step: 1, label: "次の記事", icon: faChevronDown },
          ].map(({ step, label, icon }) => (
            <button
              key={label}
              type="button"
              aria-label={label}
              disabled={step < 0 && index === 0}
              onClick={() => move(step)}
              className="size-10 cursor-pointer rounded-full text-mute hover:bg-panel hover:text-fog disabled:opacity-30"
            >
              <FontAwesomeIcon icon={icon} />
            </button>
          ))}
        </div>
      </div>
      <ErrorMessage message={error} />
      {!hasPosts && !error && !isEmpty && <Loading />}
      {!hasPosts && isEmpty && (
        <p className="text-mute">記事はまだありません。</p>
      )}
      <ul
        ref={listRef}
        aria-label="トレンドの記事"
        tabIndex={0}
        onScroll={(e) => {
          const { scrollTop, clientHeight } = e.currentTarget;
          setIndex(Math.round(scrollTop / clientHeight));
        }}
        className="min-h-0 flex-1 snap-y snap-mandatory [scrollbar-width:none] overflow-y-auto overscroll-contain rounded-3xl"
      >
        {posts.map((post, i) => (
          // 見終わって最初に戻ると、同じ記事がまた出てくることがある
          <li key={`${i}-${post.id}`} className="h-full snap-start snap-always">
            {/* 離れた所は中身を作らず、軽くする */}
            {Math.abs(i - index) <= 2 && (
              <Slide
                post={post}
                onChange={(next) =>
                  setPosts((prev) =>
                    prev.map((p) => (p.id === next.id ? next : p)),
                  )
                }
              />
            )}
          </li>
        ))}
      </ul>
    </main>
  );
};

export default Page;
