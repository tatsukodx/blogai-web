"use client";
import { useLayoutEffect, useRef } from "react";
import { usePathname } from "next/navigation";
import { useSession } from "@/app/_components/SessionProvider";
import { tabIndexOf } from "@/app/_utils/tabs";

// タブを切り替えたとき、中身を横からすべりこませる
// 右のタブへ移ったら右から、左のタブへ移ったら左から出る
const TabSlide: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const session = useSession();
  const pathname = usePathname();
  const current = session ? tabIndexOf(session, pathname) : -1;
  const previous = useRef(current);
  const ref = useRef<HTMLDivElement>(null);

  useLayoutEffect(() => {
    const from = previous.current;
    if (from === current) return;
    previous.current = current;
    if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) return;
    // 設定など、タブでない画面との行き来は、下からふわっと出す
    const start =
      from < 0 || current < 0
        ? "translateY(16px)"
        : `translateX(${current > from ? 25 : -25}%)`;
    const animation = ref.current?.animate(
      [
        { opacity: 0, transform: start },
        { opacity: 1, transform: "none" },
      ],
      { duration: 320, easing: "cubic-bezier(0.2, 0.8, 0.2, 1)" },
    );
    return () => animation?.cancel();
  }, [current]);

  return (
    <div ref={ref} className="mx-4 mt-4 mb-36 max-w-2xl md:mx-auto">
      {children}
    </div>
  );
};

export default TabSlide;
