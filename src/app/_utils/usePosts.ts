"use client";
import { useEffect, useRef, useState } from "react";
import type { Post } from "@/app/_types/Post";
import { apiFetch, toMessage } from "@/app/_utils/apiClient";
import { activityEvent, remembered } from "@/app/_utils/useApi";

type Filter = { tag?: string; author?: string; q?: string };
type Loaded = { key: string; posts: Post[]; hasMore: boolean };

const pageSize = 20;

const recall = (key: string) =>
  (remembered.get(`posts?${key}`) as Loaded | undefined) ?? null;

// 記事の一覧を、新しい順に少しずつ取ってくる。loadMore を呼ぶと、続きの古い記事が増える
// posts が null の間は「読み込み中」。前に見た分は覚えておき、開き直したときすぐに出す
export const usePosts = (filter: Filter = {}) => {
  const key = new URLSearchParams(
    Object.entries(filter).filter(([, value]) => value),
  ).toString();
  const [loaded, setLoaded] = useState<Loaded | null>(() => recall(key));
  const [error, setError] = useState<string | null>(null);
  const isLoadingMore = useRef(false);

  // 絞り込みを変えた直後は、前の一覧を出さない
  const current = loaded?.key === key ? loaded : recall(key);

  const save = (next: Loaded) => {
    remembered.set(`posts?${next.key}`, next);
    setLoaded(next);
  };

  useEffect(() => {
    let ignore = false; // 途中で別のページに移動したら結果を捨てる
    // 新しい分だけを取り直し、もう読んである古い記事はそのまま残す
    const load = async (isFirst: boolean) => {
      try {
        const latest = await apiFetch<Post[]>(
          `/api/posts?${key}&limit=${pageSize}`,
        );
        if (ignore) return;
        const old = recall(key);
        const last = latest.at(-1);
        const older =
          latest.length === pageSize && last
            ? (old?.posts ?? []).filter((p) => p.createdAt < last.createdAt)
            : [];
        save({
          key,
          posts: [...latest, ...older],
          hasMore: older.length > 0 ? old!.hasMore : latest.length === pageSize,
        });
        setError(null);
      } catch (e) {
        if (!ignore && isFirst && !recall(key)) setError(toMessage(e));
      }
    };
    const reload = () => load(false);
    load(true);
    window.addEventListener(activityEvent, reload);
    return () => {
      ignore = true;
      window.removeEventListener(activityEvent, reload);
    };
  }, [key]);

  const loadMore = async () => {
    if (!current?.hasMore || isLoadingMore.current) return;
    const last = current.posts.at(-1);
    if (!last) return;
    isLoadingMore.current = true;
    try {
      const more = await apiFetch<Post[]>(
        `/api/posts?${key}&limit=${pageSize}&before=${last.createdAt}`,
      );
      const posts = recall(key)?.posts ?? [];
      const ids = new Set(posts.map((p) => p.id));
      save({
        key,
        posts: [...posts, ...more.filter((p) => !ids.has(p.id))],
        hasMore: more.length === pageSize,
      });
    } finally {
      isLoadingMore.current = false;
    }
  };

  const remove = (id: string) => {
    if (current) {
      save({ ...current, posts: current.posts.filter((p) => p.id !== id) });
    }
  };

  return {
    posts: current?.posts ?? null,
    hasMore: current?.hasMore ?? false,
    error,
    loadMore,
    remove,
  };
};
