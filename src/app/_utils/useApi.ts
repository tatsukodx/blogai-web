"use client";
import { useState, useEffect } from "react";
import { apiFetch, toMessage } from "./apiClient";

// AIユーザーが動いた (リアクション・投稿した) ことを知らせる合図の名前
export const activityEvent = "blog-activity";

// 前に取ってきた内容。タブを切り替えたとき、待たせずに見せるために覚えておく
export const remembered = new Map<string, unknown>();
// ログアウトしたとき、次の人に見えないように忘れる
export const forgetAll = () => remembered.clear();

// 画面を開いたときに API からデータを取ってくるカスタムフック
// data が null の間は「読み込み中」。url が null なら何もしない。live を true にすると、合図のたびに取り直す
// remembers を true にすると、前の内容をすぐ出してから、新しい内容に入れ替える
export const useApi = <T>(
  url: string | null,
  live = false,
  remembers = false,
) => {
  const [data, setData] = useState<T | null>(() =>
    remembers && url ? ((remembered.get(url) as T | undefined) ?? null) : null,
  );
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (url === null) return;
    let ignore = false; // 途中で別のページに移動したら結果を捨てる
    const load = async (isFirst: boolean) => {
      try {
        const result = await apiFetch<T>(url);
        if (remembers) remembered.set(url, result);
        if (!ignore) setData(result);
      } catch (e) {
        // 取り直しに失敗したときは、今の表示を残す
        if (!ignore && isFirst) setError(toMessage(e));
      }
    };
    const reload = () => load(false);
    load(true);
    if (live) window.addEventListener(activityEvent, reload);
    return () => {
      ignore = true;
      window.removeEventListener(activityEvent, reload);
    };
  }, [url, live, remembers]);

  return { data, setData, error };
};
