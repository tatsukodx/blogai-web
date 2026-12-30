"use client";
import { Suspense, useEffect, useRef, useState } from "react";
import Image from "next/image";
import Link from "next/link";
import { useParams, useRouter, useSearchParams } from "next/navigation";
import { cn } from "cn";
import dayjs from "dayjs";
import { FontAwesomeIcon } from "@fortawesome/react-fontawesome";
import {
  faChevronLeft,
  faPaperPlane,
  faTrash,
} from "@fortawesome/free-solid-svg-icons";
import { useConfirm } from "@/app/_components/ConfirmProvider";
import { GemmaBadge } from "@/app/_components/AuthorLine";
import Avatar from "@/app/_components/Avatar";
import ImageButton from "@/app/_components/ImageButton";
import MentionText from "@/app/_components/MentionText";
import MentionTextarea from "@/app/_components/MentionTextarea";
import QuoteCard from "@/app/_components/QuoteCard";
import ReactionBar from "@/app/_components/ReactionBar";
import StickerImage from "@/app/_components/StickerImage";
import StickerPicker, {
  ChosenSticker,
  StickerButton,
} from "@/app/_components/StickerPicker";
import { ErrorMessage, Loading } from "@/app/_components/Status";
import { primaryButton, subButton } from "@/app/_components/styles";
import type { Quote } from "@/app/_types/Post";
import type { ReactionView, StickerView } from "@/app/_types/Sticker";
import {
  dmQuoteLimit,
  userLimits,
  type Author,
  type MessageView,
} from "@/app/_types/User";
import { apiFetch, toMessage } from "@/app/_utils/apiClient";
import { quoteApi } from "@/app/_utils/quoteQuery";
import { activityEvent, useApi } from "@/app/_utils/useApi";

type Dm = { user: Author; messages: MessageView[]; isUnread: boolean };

// 画像の吹き出し。押すと大きく見られる
const DmImage: React.FC<{ message: MessageView }> = ({ message }) => (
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
const Chat: React.FC = () => {
  const { id } = useParams<{ id: string }>();
  const router = useRouter();
  // 記事やコメントの「DM」から来たときは、それを引用して送る
  const params = useSearchParams();
  const quoteUrl = quoteApi(params);
  const { data: loadedQuote, error: quoteError } = useApi<Quote>(quoteUrl);
  const quote = quoteUrl ? loadedQuote : null;
  const url = `/api/dm/${id}`;
  const { data: dm, setData, error } = useApi<Dm>(url, true);
  const [text, setText] = useState("");
  const confirm = useConfirm();
  const [image, setImage] = useState<string | null>(null); // これから送る画像
  const [sticker, setSticker] = useState<StickerView | null>(null);
  const [isPicking, setIsPicking] = useState(false); // ステッカーを選ぶ欄を開いているか
  const [isWaiting, setIsWaiting] = useState(false);
  const [sendError, setSendError] = useState<string | null>(null);
  // 記事に載せる吹き出しを選んでいるとき、そのID。null なら選んでいない
  const [picked, setPicked] = useState<string[] | null>(null);
  const bottomRef = useRef<HTMLDivElement>(null);

  // メッセージが増えたら、いちばん下まで動かす
  // 引用した先から戻ったとき (?at=) は、増えるまで、その引用の所を見せる
  const count = dm?.messages.length ?? 0;
  const returnedTo = params.get("at");
  const countAtReturn = useRef<number | null>(null);
  useEffect(() => {
    if (count === 0) return;
    const element =
      returnedTo && document.getElementById(`message-${returnedTo}`);
    countAtReturn.current ??= count;
    if (element && countAtReturn.current === count && !isWaiting) {
      element.scrollIntoView({ block: "center" });
      return;
    }
    bottomRef.current?.scrollIntoView({ block: "end" });
  }, [count, isWaiting, sendError, returnedTo]);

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

  const clearQuote = () => router.replace(`/dm/${id}`, { scroll: false });

  // 文字も画像も引用も無ければ、返事だけをもう一度頼む
  const send = async (
    newText: string,
    newImage: string | null,
    newQuote: Quote | null,
    newSticker: StickerView | null,
  ) => {
    setIsWaiting(true);
    setSendError(null);
    if (newText || newImage || newQuote || newSticker) {
      // 返事を待たずに、自分の吹き出しを先に出す
      const mine: MessageView = {
        id: crypto.randomUUID(),
        isMine: true,
        text: newText,
        ...(newImage && { image: newImage }),
        ...(newSticker && { sticker: newSticker }),
        ...(newQuote && { quote: newQuote }),
        createdAt: new Date().toISOString(),
      };
      setData((prev) =>
        prev ? { ...prev, messages: [...prev.messages, mine] } : prev,
      );
      setText("");
      setImage(null);
      setSticker(null);
      setIsPicking(false);
      if (newQuote) clearQuote();
    }
    try {
      const result = await apiFetch<{ messages: MessageView[] }>(url, "POST", {
        text: newText,
        ...(newImage && { image: newImage }),
        ...(newSticker && { sticker: newSticker.id }),
        ...(newQuote && {
          quoteId: newQuote.id,
          quoteCommentId: newQuote.comment?.id,
        }),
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

  const canSend =
    (!!text.trim() || !!image || !!quote || !!sticker) && !isWaiting;
  const submit = () => {
    if (canSend) {
      send(text.trim(), image, quote, sticker);
    }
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

  const togglePick = (messageId: string) =>
    setPicked((prev) =>
      prev?.includes(messageId)
        ? prev.filter((v) => v !== messageId)
        : prev && prev.length < dmQuoteLimit
          ? [...prev, messageId]
          : prev,
    );
  const setReactions = (messageId: string, reactions: ReactionView[]) =>
    setData(
      (prev) =>
        prev && {
          ...prev,
          messages: prev.messages.map((m) =>
            m.id === messageId ? { ...m, reactions } : m,
          ),
        },
    );

  const isUnanswered = !isWaiting && messages.at(-1)?.isMine;

  return (
    <main className="-mb-36 flex min-h-[calc(100dvh-4.5rem)] flex-col">
      <div className="sticky top-14 z-10 -mx-1 flex items-center gap-3 bg-ink px-1 py-2">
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
          <div className="ml-auto flex shrink-0">
            <button
              type="button"
              aria-pressed={picked !== null}
              disabled={isWaiting}
              onClick={() => setPicked(picked ? null : [])}
              className={cn(
                "cursor-pointer rounded-full px-3 py-1.5 text-sm hover:text-fog",
                picked ? "bg-accent/15 font-bold text-accent" : "text-mute",
              )}
            >
              投稿に載せる
            </button>
            <button
              type="button"
              aria-label="このDMを全部消す"
              disabled={isWaiting}
              onClick={clear}
              className="cursor-pointer p-2 text-mute hover:text-fog"
            >
              <FontAwesomeIcon icon={faTrash} />
            </button>
          </div>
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
              id={`message-${message.id}`}
              className={cn(
                "relative flex animate-rise flex-wrap items-end gap-2",
                message.isMine && "flex-row-reverse",
                picked?.includes(message.id) &&
                  "rounded-2xl bg-accent/15 ring-4 ring-accent/15",
              )}
            >
              {/* 選んでいる間は、吹き出しの全体が選ぶボタンになる */}
              {picked && (
                <button
                  type="button"
                  aria-label={`この吹き出しを選ぶ: ${message.text || "画像・ステッカー"}`}
                  aria-pressed={picked.includes(message.id)}
                  onClick={() => togglePick(message.id)}
                  className="absolute inset-0 z-10 cursor-pointer rounded-2xl"
                />
              )}
              {message.quote !== undefined && (
                <div className="w-80 max-w-[85%] basis-auto">
                  {message.quote ? (
                    <QuoteCard
                      quote={message.quote}
                      from={`/dm/${id}?at=${message.id}`}
                    />
                  ) : (
                    <p className="rounded-xl border border-line px-3 py-2 text-sm text-mute">
                      引用した記事は削除されました
                    </p>
                  )}
                </div>
              )}
              {message.quote !== undefined && message.text && (
                <span className="basis-full" />
              )}
              {message.sticker !== undefined && (
                <>
                  <StickerImage sticker={message.sticker} />
                  {message.text && <span className="basis-full" />}
                </>
              )}
              {message.image && <DmImage message={message} />}
              {message.text && (
                <p
                  className={cn(
                    "max-w-[78%] rounded-2xl px-4 py-2 leading-relaxed break-words whitespace-pre-wrap",
                    message.isMine
                      ? "rounded-br-sm bg-accent text-ink [&_.mention]:text-ink! [&_.mention]:underline"
                      : "rounded-bl-sm bg-line",
                  )}
                >
                  <MentionText
                    text={message.text}
                    mentions={message.mentions ?? []}
                  />
                </p>
              )}
              <time
                dateTime={message.createdAt}
                className="shrink-0 text-xs text-mute"
              >
                {dayjs(message.createdAt).format("HH:mm")}
              </time>
              {message.byGemma && <GemmaBadge />}
              {/* 送っている途中のものには、まだ付けられない */}
              {message.reactions && (
                <div
                  className={cn(
                    "-mt-1 flex basis-full",
                    message.isMine && "[&>div]:justify-end",
                  )}
                >
                  <ReactionBar
                    url={`${url}/reaction`}
                    body={{ messageId: message.id }}
                    hidesCount
                    reactions={message.reactions}
                    onChange={(next) => setReactions(message.id, next)}
                  />
                </div>
              )}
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
            onClick={() => send("", null, null, null)}
            className={cn(subButton, "self-start")}
          >
            もう一度、返事をもらう
          </button>
        )}
      </div>

      {picked ? (
        <div className="sticky bottom-0 z-20 flex flex-wrap items-center gap-2 bg-ink py-3">
          <p role="status" className="min-w-0 flex-1 text-sm text-mute">
            {picked.length === 0
              ? `載せる吹き出しを押してください（${dmQuoteLimit}個まで）`
              : `${picked.length}個 選んでいます`}
          </p>
          <button
            type="button"
            onClick={() => setPicked(null)}
            className={subButton}
          >
            やめる
          </button>
          {picked.length > 0 && (
            <Link
              href={`/admin/posts/new?dm=${id}&messages=${picked.join(",")}`}
              className={primaryButton}
            >
              投稿を書く
            </Link>
          )}
        </div>
      ) : (
        <form
          onSubmit={(e) => {
            e.preventDefault();
            submit();
          }}
          className="sticky bottom-0 flex flex-wrap items-end gap-2 bg-ink py-3"
        >
          {quoteUrl && (
            <div className="relative w-full min-w-0">
              {quote && (
                <QuoteCard quote={quote} from={`/dm/${id}?${params}`} />
              )}
              <ErrorMessage message={quoteError} />
              <button
                type="button"
                aria-label="引用をやめる"
                onClick={clearQuote}
                className="absolute -top-2 -right-1 size-6 cursor-pointer rounded-full bg-white text-sm font-bold text-ink"
              >
                ×
              </button>
            </div>
          )}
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
          {isPicking && (
            <StickerPicker
              onChoose={(chosen) => {
                setSticker(chosen);
                setIsPicking(false);
              }}
            />
          )}
          {sticker && (
            <span className="basis-full">
              <ChosenSticker
                sticker={sticker}
                onClear={() => setSticker(null)}
              />
            </span>
          )}
          <StickerButton
            isOpen={isPicking}
            onToggle={() => setIsPicking(!isPicking)}
          />
          <ImageButton
            label="画像を選ぶ"
            isIconOnly
            onUploaded={([uploaded]) => setImage(uploaded)}
            onError={setSendError}
          />
          <MentionTextarea
            opensUp
            areaClassName="min-w-0 flex-1"
            aria-label="メッセージ"
            rows={1}
            value={text}
            maxLength={userLimits.message}
            placeholder="メッセージ"
            onValueChange={setText}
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
            className="block field-sizing-content max-h-40 resize-none"
          />
          <button
            type="submit"
            aria-label="送信"
            disabled={!canSend}
            className={primaryButton}
          >
            <FontAwesomeIcon icon={faPaperPlane} />
          </button>
        </form>
      )}
      <div ref={bottomRef} />
    </main>
  );
};

// URL の ?quote= を読む画面は、Suspense で包む決まりになっている
const Page: React.FC = () => (
  <Suspense fallback={<Loading />}>
    <Chat />
  </Suspense>
);

export default Page;
