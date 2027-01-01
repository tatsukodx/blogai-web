"use client";
import { useSyncExternalStore } from "react";
import { timeAgo } from "@/app/_utils/timeAgo";

// 「3分前」の表示を、画面を開いたままでも進める。30秒ごとに、全部まとめて書きかえる
const listeners = new Set<() => void>();
let timer: ReturnType<typeof setInterval> | undefined;
const subscribe = (listener: () => void) => {
  listeners.add(listener);
  timer ??= setInterval(() => listeners.forEach((l) => l()), 30 * 1000);
  return () => {
    listeners.delete(listener);
    if (listeners.size === 0) {
      clearInterval(timer);
      timer = undefined;
    }
  };
};

const TimeAgo: React.FC<{ at: string }> = ({ at }) => {
  const text = useSyncExternalStore(
    subscribe,
    () => timeAgo(at),
    () => "",
  );
  return <>{text}</>;
};

export default TimeAgo;
