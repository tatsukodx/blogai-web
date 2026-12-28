"use client";
import { useEffect, useRef, useState } from "react";
import Image from "next/image";
import Link from "next/link";
import { useParams } from "next/navigation";
import { cn } from "cn";
import dayjs from "dayjs";
import { FontAwesomeIcon } from "@fortawesome/react-fontawesome";
import {
  faChevronLeft,
  faPaperPlane,
  faTrash,
} from "@fortawesome/free-solid-svg-icons";
import { useConfirm } from "@/app/_components/ConfirmProvider";
import Avatar from "@/app/_components/Avatar";
import ImageButton from "@/app/_components/ImageButton";
import { ErrorMessage, Loading } from "@/app/_components/Status";
import { primaryButton, subButton, textInput } from "@/app/_components/styles";
import { userLimits, type Author, type Message } from "@/app/_types/User";
import { apiFetch, toMessage } from "@/app/_utils/apiClient";
import { activityEvent, useApi } from "@/app/_utils/useApi";

type Dm = { user: Author; messages: Message[]; isUnread: boolean };

// 画像の吹き出し。押すと大きく見られる
const DmImage: React.FC<{ message: Message }> = ({ message }) => (
  <a
    href={message.image}
    target="_blank"
    rel="noreferrer"
    className="w-64 max-w-[70%]"
  >
    <Image
      src={message.image!}
      alt={message.isMine ? "自分が送った画像" : "届いた画像"}
      width={512}
      height={288}
      unoptimized
      className="h-auto max-h-80 w-full rounded-2xl object-cover"
    />
    {!message.isMine && (
      <span className="text-xs text-mute">AIが作った画像</span>
    )}
  </a>
);

// 1人のユーザーとのDM
const Page: React.FC = () => {
  const { id } = useParams<{ id: string }>();
  const url = `/api/dm/${id}`;
  const { data: dm, setData, error } = useApi<Dm>(url, true);
  const [text, setText] = useState("");
  const confirm = useConfirm();
  const [image, setImage] = useState<string | null>(null); // これから送る画像
  const [isWaiting, setIsWaiting] = useState(false);
  const [sendError, setSendError] = useState<string | null>(null);
  const bottomRef = useRef<HTMLDivElement>(null);

  // メッセージが増えたら、いちばん下まで動かす
  const count = dm?.messages.length ?? 0;
  useEffect(() => {
    bottomRef.current?.scrollIntoView({ block: "end" });
  }, [count, isWaiting, sendError]);

  // 開いているので、届いたらすぐ既読にする
  const hasUnread = !!dm?.isUnread;
  useEffect(() => {
    if (!hasUnread) return;
    apiFetch(url, "PUT")
      .then(() => {
        setData((prev) => prev && { ...prev, isUnread: false });
        window.dispatchEvent(new Event(activityEvent)); // ベルの数を直す
      })
      .catch(console.warn);
  }, [hasUnread, url, setData]);

  if (error) return <ErrorMessage message={error} />;
  if (!dm) return <Loading />;
  const { user, messages } = dm;

  // 文字も画像も無ければ、返事だけをもう一度頼む
  const send = async (newText: string, newImage: string | null) => {
    setIsWaiting(true);
    setSendError(null);
    if (newText || newImage) {
      // 返事を待たずに、自分の吹き出しを先に出す
      const mine: Message = {
        id: crypto.randomUUID(),
        isMine: true,
        text: newText,
        ...(newImage && { image: newImage }),
        createdAt: new Date().toISOString(),
      };
      setData((prev) =>
        prev ? { ...prev, messages: [...prev.messages, mine] } : prev,
      );
      setText("");
      setImage(null);
    }
    try {
      const result = await apiFetch<{ messages: Message[] }>(url, "POST", {
        text: newText,
        ...(newImage && { image: newImage }),
      });
      setData(
        (prev) =>
          prev && { ...prev, messages: result.messages, isUnread: true },
      );
    } catch (e) {
      setSendError(toMessage(e));
    } finally {
      setIsWaiting(false);
    }
  };

  const submit = () => {
    if ((text.trim() || image) && !isWaiting) send(text.trim(), image);
  };

  const clear = async () => {
    if (!(await confirm(`${user.name}とのDMを全部消しますか？`))) return;
    try {
      await apiFetch(url, "DELETE");
      setData({ user, messages: [], isUnread: false });
      setSendError(null);
    } catch (e) {
      setSendError(toMessage(e));
    }
  };

  const isUnanswered = !isWaiting && messages.at(-1)?.isMine;

  return (
    <main className="-mb-28 flex min-h-[calc(100dvh-4.5rem)] flex-col">
      <div className="sticky top-0 z-10 -mx-1 flex items-center gap-3 bg-ink px-1 py-2">
        <Link href="/dm" aria-label="DMの一覧に戻る" className="p-2 text-mute">
          <FontAwesomeIcon icon={faChevronLeft} />
        </Link>
        <Link
          href={`/users/${id}`}
          className="flex min-w-0 items-center gap-2.5 hover:underline"
        >
          <Avatar icon={user.icon} color={user.color} image={user.image} />
          <h1 className="truncate text-lg font-bold">{user.name}</h1>
        </Link>
        {messages.length > 0 && (
          <button
            type="button"
            aria-label="このDMを全部消す"
            disabled={isWaiting}
            onClick={clear}
            className="ml-auto cursor-pointer p-2 text-mute hover:text-fog"
          >
            <FontAwesomeIcon icon={faTrash} />
          </button>
        )}
      </div>

      <div className="flex flex-1 flex-col justify-end gap-2 py-4">
        {messages.length === 0 && (
          <p className="text-center text-sm text-mute">
            {user.name}に話しかけてみましょう。返事はAIが書きます。
          </p>
        )}
        <ul className="space-y-2" aria-live="polite">
          {messages.map((message) => (
            <li
              key={message.id}
              className={cn(
                "flex animate-rise flex-wrap items-end gap-2",
                message.isMine && "flex-row-reverse",
              )}
            >
              {message.image && <DmImage message={message} />}
              {message.text && (
                <p
                  className={cn(
                    "max-w-[78%] rounded-2xl px-4 py-2 leading-relaxed break-words whitespace-pre-wrap",
                    message.isMine
                      ? "rounded-br-sm bg-accent text-ink"
                      : "rounded-bl-sm bg-line",
                  )}
                >
                  {message.text}
                </p>
              )}
              <time
                dateTime={message.createdAt}
                className="shrink-0 text-xs text-mute"
              >
                {dayjs(message.createdAt).format("HH:mm")}
              </time>
            </li>
          ))}
        </ul>
        {isWaiting && (
          <p role="status" className="text-sm text-mute">
            {user.name}が入力しています...
          </p>
        )}
        <ErrorMessage message={sendError} />
        {isUnanswered && (
          <button
            type="button"
            onClick={() => send("", null)}
            className={cn(subButton, "self-start")}
          >
            もう一度、返事をもらう
          </button>
        )}
      </div>

      <form
        onSubmit={(e) => {
          e.preventDefault();
          submit();
        }}
        className="sticky bottom-0 flex flex-wrap items-end gap-2 bg-ink py-3"
      >
        {image && (
          <span className="relative basis-full">
            <Image
              src={image}
              alt="これから送る画像"
              width={80}
              height={80}
              unoptimized
              className="size-20 rounded-lg object-cover"
            />
            <button
              type="button"
              aria-label="画像をやめる"
              onClick={() => setImage(null)}
              className="absolute -top-2 left-16 size-6 cursor-pointer rounded-full bg-white text-sm font-bold text-ink"
            >
              ×
            </button>
          </span>
        )}
        <ImageButton
          label="画像を選ぶ"
          isIconOnly
          onUploaded={([uploaded]) => setImage(uploaded)}
          onError={setSendError}
        />
        <textarea
          aria-label="メッセージ"
          rows={1}
          value={text}
          maxLength={userLimits.message}
          placeholder="メッセージ"
          onChange={(e) => setText(e.target.value)}
          onKeyDown={(e) => {
            // Enter で送信、Shift + Enter で改行。変換中の Enter では送らない
            if (
              e.key === "Enter" &&
              !e.shiftKey &&
              !e.nativeEvent.isComposing
            ) {
              e.preventDefault();
              submit();
            }
          }}
          className={cn(
            textInput,
            "field-sizing-content max-h-40 min-w-0 flex-1 resize-none",
          )}
        />
        <button
          type="submit"
          aria-label="送信"
          disabled={(!text.trim() && !image) || isWaiting}
          className={primaryButton}
        >
          <FontAwesomeIcon icon={faPaperPlane} />
        </button>
      </form>
      <div ref={bottomRef} />
    </main>
  );
};

export default Page;
