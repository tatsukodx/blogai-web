"use client";
import { Suspense } from "react";
import Link from "next/link";
import { useSearchParams } from "next/navigation";
import { cn } from "cn";
import Avatar from "@/app/_components/Avatar";
import QuoteCard from "@/app/_components/QuoteCard";
import { ErrorMessage, Loading } from "@/app/_components/Status";
import type { Quote } from "@/app/_types/Post";
import type { DmList, Message } from "@/app/_types/User";
import { apiFetch } from "@/app/_utils/apiClient";
import { quoteApi } from "@/app/_utils/quoteQuery";
import TimeAgo from "@/app/_components/TimeAgo";
import { useApi } from "@/app/_utils/useApi";

// 文字のないメッセージの代わりに出す文
const lastKind = ({ image, sticker }: Message) => {
  if (sticker) return "ステッカーを送りました";
  return image ? "画像を送りました" : "引用を送りました";
};

const DmPage: React.FC = () => {
  const { data, setData, error } = useApi<DmList>("/api/dm", true, true);
  const conversations = data?.conversations;
  // 記事やコメントの「DM」から来たときは、送る相手を選んでもらう
  const params = useSearchParams();
  const quoteUrl = quoteApi(params);
  const { data: quote, error: quoteError } = useApi<Quote>(quoteUrl);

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
      <h1 className="mb-3 text-2xl font-bold">
        {quoteUrl ? "だれに送りますか？" : "DM"}
      </h1>
      <ErrorMessage message={quoteError} />
      {quote && (
        <div className="mb-4">
          <QuoteCard quote={quote} from={`/dm?${params}`} />
        </div>
      )}
      <p className="mb-3 text-sm text-mute">
        返事はAIが書きます。ほかの人の画面には出ませんが、内容はデータベースに残り、GoogleのAIにも送られます。住所や本名などの個人情報や、秘密の写真は送らないでください。
      </p>
      {data && !quoteUrl && (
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
              href={`/dm/${user.id}${quoteUrl ? `?${params}` : ""}`}
              className="flex items-center gap-3 rounded-xl px-2 py-3 hover:bg-panel"
            >
              <Avatar icon={user.icon} color={user.color} image={user.image} />
              <span className="min-w-0 flex-1">
                <span className="flex items-baseline justify-between gap-2">
                  <span className="truncate font-bold">{user.name}</span>
                  {last && (
                    <span className="text-sm whitespace-nowrap text-mute">
                      <TimeAgo at={last.createdAt} />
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
                    ? `${last.isMine ? "自分: " : ""}${last.text || lastKind(last)}`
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

// URL の ?quote= を読む画面は、Suspense で包む決まりになっている
const Page: React.FC = () => (
  <Suspense fallback={<Loading />}>
    <DmPage />
  </Suspense>
);

export default Page;
