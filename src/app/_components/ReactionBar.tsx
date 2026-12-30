"use client";
import { useState } from "react";
import Image from "next/image";
import { cn } from "cn";
import { FontAwesomeIcon } from "@fortawesome/react-fontawesome";
import { faFaceSmile } from "@fortawesome/free-solid-svg-icons";
import { ErrorMessage, Loading } from "@/app/_components/Status";
import type { ReactionView, StickerItem } from "@/app/_types/Sticker";
import { apiFetch, toMessage } from "@/app/_utils/apiClient";
import { useApi } from "@/app/_utils/useApi";

type Props = {
  url: string; // リアクションを送る API
  body?: { messageId: string }; // DMのとき、どの吹き出しか
  reactions: ReactionView[];
  onChange: (reactions: ReactionView[]) => void;
  maxShown?: number; // 並べる種類の数。残りは合計の数でだけ分かる
  hidesCount?: boolean; // 数を出さない (2人だけのDM用)
  children?: React.ReactNode; // ボタンの右に並べるもの
};

// 付けるステッカーを選ぶ欄。押すとすぐに付く
const Choices: React.FC<{
  mineId: string | undefined;
  onChoose: (id: string) => void;
}> = ({ mineId, onChoose }) => {
  const { data, error } = useApi<StickerItem[]>("/api/stickers");
  return (
    <div className="mt-1.5 basis-full rounded-2xl border border-line bg-panel p-2">
      <ErrorMessage message={error} />
      {!data && !error && <Loading />}
      <ul
        aria-label="リアクションを選ぶ"
        className="grid max-h-40 grid-cols-[repeat(auto-fill,minmax(3rem,1fr))] gap-1 overflow-y-auto"
      >
        {data?.map(({ id, name, url }) => (
          <li key={id}>
            <button
              type="button"
              aria-label={name}
              title={name}
              aria-pressed={id === mineId}
              onClick={() => onChoose(id)}
              className={cn(
                "flex w-full cursor-pointer justify-center rounded-xl p-1 transition hover:bg-line active:scale-90",
                id === mineId && "bg-accent/20 ring-2 ring-accent",
              )}
            >
              <Image
                src={url}
                alt=""
                width={40}
                height={40}
                unoptimized
                loading="lazy"
                className="size-10 object-contain"
              />
            </button>
          </li>
        ))}
      </ul>
    </div>
  );
};

// 記事・コメント・DMで共通のリアクション。1人1つで、選び直すと入れ替わり、同じものを押すと外れる
const ReactionBar: React.FC<Props> = (props) => {
  const { url, body, reactions, onChange, maxShown, hidesCount, children } =
    props;
  const [isOpen, setIsOpen] = useState(false);
  const [isSending, setIsSending] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const total = reactions.reduce((sum, r) => sum + r.count, 0);
  const mine = reactions.find((r) => r.isMine);
  const mineId = mine?.sticker.id;
  // 自分が付けたものは、少なくても必ず見せる
  const top = reactions.slice(0, maxShown);
  const shown = mine && !top.includes(mine) ? [...top.slice(0, -1), mine] : top;

  const send = async (id: string) => {
    setIsOpen(false);
    setIsSending(true);
    setError(null);
    try {
      onChange(
        await apiFetch<ReactionView[]>(url, "POST", {
          ...body,
          sticker: id === mineId ? null : id,
        }),
      );
    } catch (e) {
      setError(toMessage(e));
    } finally {
      setIsSending(false);
    }
  };

  return (
    <div className="flex min-w-0 flex-1 flex-wrap items-center gap-x-1 gap-y-1">
      <button
        type="button"
        aria-expanded={isOpen}
        aria-label={
          hidesCount ? "リアクションする" : `リアクションする（${total}件）`
        }
        disabled={isSending}
        onClick={() => setIsOpen(!isOpen)}
        className={cn(
          "inline-flex shrink-0 cursor-pointer items-center gap-1.5 rounded-full px-2.5 py-1 text-sm tabular-nums hover:bg-line hover:text-fog",
          mineId || isOpen ? "font-bold text-accent" : "text-mute",
        )}
      >
        <FontAwesomeIcon icon={faFaceSmile} />
        {/* key が変わると作り直されるので、数字が変わるたびに動く */}
        {!hidesCount && (
          <span key={total} className="animate-bump">
            {total}
          </span>
        )}
      </button>
      {shown.map(({ sticker, count, names, isMine }) => (
        <button
          key={sticker.id}
          type="button"
          aria-pressed={isMine}
          aria-label={`${sticker.name} ${count}件`}
          title={`${sticker.name}: ${names.join("、")}${count > names.length ? " ほか" : ""}`}
          disabled={isSending}
          onClick={() => send(sticker.id)}
          className={cn(
            "inline-flex shrink-0 animate-pop cursor-pointer items-center gap-1 rounded-full border py-0.5 pr-2 pl-1 text-sm tabular-nums transition active:scale-90",
            isMine
              ? "border-accent bg-accent/15 font-bold text-accent"
              : "border-line bg-ink/40 text-mute hover:border-mute",
          )}
        >
          <Image
            src={sticker.url}
            alt=""
            width={24}
            height={24}
            unoptimized
            className="size-6 object-contain"
          />
          {hidesCount ? names.join("、") : count}
        </button>
      ))}
      {children}
      {isOpen && <Choices mineId={mineId} onChoose={send} />}
      {error && (
        <div className="basis-full">
          <ErrorMessage message={error} />
        </div>
      )}
    </div>
  );
};

export default ReactionBar;
