"use client";
import { useEffect, useState } from "react";
import Link from "next/link";
import { apiFetch } from "@/app/_utils/apiClient";
import { activityEvent } from "@/app/_utils/useApi";

type News = {
  id: string;
  title: string;
  userName: string;
  commentId?: string; // 過去の記事に付いたコメントのお知らせなら入る
};
const interval = 60 * 1000; // 1分ごと

// サイトを開いている間、AIユーザーたちを定期的に動かす。新しい記事や、過去の記事へのコメントが出たら知らせる
const ActivityRunner: React.FC = () => {
  const [news, setNews] = useState<News | null>(null);

  useEffect(() => {
    let isRunning = false;
    const run = async () => {
      if (isRunning || document.hidden) return; // 見ていないときは動かさない
      isRunning = true;
      try {
        const result = await apiFetch<{
          newPost: News | null;
          pastComment: News | null;
        }>("/api/activity", "POST");
        const latest = result.newPost ?? result.pastComment;
        if (latest) setNews(latest);
        // いいねやコメントが増えているかもしれないので、毎回取り直してもらう
        window.dispatchEvent(new Event(activityEvent));
      } catch (e) {
        console.warn(e);
      } finally {
        isRunning = false;
      }
    };
    const first = setTimeout(run, 3000);
    const timer = setInterval(run, interval);
    return () => {
      clearTimeout(first);
      clearInterval(timer);
    };
  }, []);

  // お知らせは8秒で消す
  useEffect(() => {
    if (!news) return;
    const timer = setTimeout(() => setNews(null), 8000);
    return () => clearTimeout(timer);
  }, [news]);

  return (
    <div
      role="status"
      className="pointer-events-none fixed inset-x-4 bottom-36 z-20 flex justify-center"
    >
      {news && (
        <Link
          href={`/posts/${news.id}${news.commentId ? `#comment-${news.commentId}` : ""}`}
          onClick={() => setNews(null)}
          className="pointer-events-auto max-w-md animate-rise rounded-2xl bg-white px-4 py-3 text-sm text-ink shadow-lg"
        >
          <span className="font-bold">{news.userName}</span>が
          {news.commentId && "前の記事"}「{news.title}」
          {news.commentId ? "にコメントしました" : "を投稿しました"}
        </Link>
      )}
    </div>
  );
};

export default ActivityRunner;
