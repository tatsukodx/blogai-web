"use client";
import { useEffect, useRef, useState } from "react";
import { ErrorMessage } from "@/app/_components/Status";
import { subButton } from "@/app/_components/styles";
import { toMessage } from "@/app/_utils/apiClient";

type Props = { hasMore: boolean; onMore: () => Promise<void> };

// 一覧のいちばん下に置く。近くまで来たら、自動で続きを読み込む
const LoadMore: React.FC<Props> = ({ hasMore, onMore }) => {
  const ref = useRef<HTMLDivElement>(null);
  const [isLoading, setIsLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const load = async () => {
    setIsLoading(true);
    setError(null);
    try {
      await onMore();
    } catch (e) {
      setError(toMessage(e)); // 自動ではやり直さず、ボタンを押してもらう
    } finally {
      setIsLoading(false);
    }
  };
  const loadRef = useRef(load);
  useEffect(() => {
    loadRef.current = load;
  });

  const canWatch = hasMore && !isLoading && !error;
  useEffect(() => {
    const element = ref.current;
    if (!element || !canWatch) return;
    const observer = new IntersectionObserver(
      ([entry]) => {
        if (entry.isIntersecting) loadRef.current();
      },
      { rootMargin: "600px" },
    );
    observer.observe(element);
    return () => observer.disconnect();
  }, [canWatch]);

  if (!hasMore) return null;
  return (
    <div ref={ref} className="flex flex-col items-center gap-2 py-4">
      <ErrorMessage message={error} />
      <button
        type="button"
        disabled={isLoading}
        onClick={load}
        className={subButton}
      >
        {isLoading ? "読み込み中..." : "もっと前の記事を見る"}
      </button>
    </div>
  );
};

export default LoadMore;
