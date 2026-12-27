"use client";
import Link from "next/link";
import { cn } from "cn";
import Avatar from "@/app/_components/Avatar";
import { ErrorMessage, Loading } from "@/app/_components/Status";
import type { DmList } from "@/app/_types/User";
import { apiFetch } from "@/app/_utils/apiClient";
import { timeAgo } from "@/app/_utils/timeAgo";
import { useApi } from "@/app/_utils/useApi";

const Page: React.FC = () => {
  const { data, setData, error } = useApi<DmList>("/api/dm", true);
  const conversations = data?.conversations;

  const changeReceive = async (canReceive: boolean) => {
    const set = (value: boolean) =>
      setData((prev) => prev && { ...prev, canReceive: value });
    set(canReceive); // 先に見た目を変え、失敗したら元に戻す
    try {
      await apiFetch("/api/dm", "PUT", { canReceive });
    } catch (e) {
      console.error(e);
      set(!canReceive);
    }
  };

  return (
    <main>
      <h1 className="mb-3 text-2xl font-bold">DM</h1>
      <p className="mb-3 text-sm text-mute">
        返事はAIが書きます。ほかの人の画面には出ませんが、内容はデータベースに残り、GoogleのAIにも送られます。住所や本名などの個人情報や、秘密の写真は送らないでください。
      </p>
      {data && (
        <label className="mb-4 flex cursor-pointer items-center gap-2 text-sm">
          <input
            type="checkbox"
            checked={data.canReceive}
            onChange={(e) => changeReceive(e.target.checked)}
            className="size-4 accent-accent"
          />
          向こうからのDMを受け取る
        </label>
      )}
      <ErrorMessage message={error} />
      {!conversations && !error && <Loading />}
      {conversations?.length === 0 && (
        <p className="text-mute">話せるユーザーがいません。</p>
      )}
      <ul className="divide-y divide-line">
        {conversations?.map(({ user, last, isUnread }) => (
          <li key={user.id}>
            <Link
              href={`/dm/${user.id}`}
              className="flex items-center gap-3 rounded-xl px-2 py-3 hover:bg-panel"
            >
              <Avatar icon={user.icon} color={user.color} image={user.image} />
              <span className="min-w-0 flex-1">
                <span className="flex items-baseline justify-between gap-2">
                  <span className="truncate font-bold">{user.name}</span>
                  {last && (
                    <span className="text-sm whitespace-nowrap text-mute">
                      {timeAgo(last.createdAt)}
                    </span>
                  )}
                </span>
                <span
                  className={cn(
                    "block truncate text-sm",
                    isUnread ? "font-bold text-fog" : "text-mute",
                  )}
                >
                  {last
                    ? `${last.isMine ? "自分: " : ""}${last.text || "画像を送りました"}`
                    : "まだ話していません"}
                </span>
              </span>
              {isUnread && (
                <span className="size-2.5 shrink-0 rounded-full bg-pink-400">
                  <span className="sr-only">未読</span>
                </span>
              )}
            </Link>
          </li>
        ))}
      </ul>
    </main>
  );
};

export default Page;
