"use client";
import { useState } from "react";
import Image from "next/image";
import { cn } from "cn";
import { FontAwesomeIcon } from "@fortawesome/react-fontawesome";
import { faQuoteRight } from "@fortawesome/free-solid-svg-icons";
import ImageButton from "@/app/_components/ImageButton";
import MentionTextarea from "@/app/_components/MentionTextarea";
import PostPicker from "@/app/_components/PostPicker";
import StickerPicker, {
  ChosenSticker,
  StickerButton,
} from "@/app/_components/StickerPicker";
import { ErrorMessage } from "@/app/_components/Status";
import { primaryButton, subButton } from "@/app/_components/styles";
import type { Post } from "@/app/_types/Post";
import type { StickerView } from "@/app/_types/Sticker";
import { userLimits } from "@/app/_types/User";
import { toMessage } from "@/app/_utils/apiClient";

// 送る中身。文章が空でも、ほかのどれかがあれば送れる
export type CommentDraft = {
  text: string;
  sticker?: string;
  image?: string;
  quoteId?: string; // 引用する記事
};

type Props = {
  postId: string; // コメントを付ける記事
  label: string;
  autoFocus?: boolean;
  onSubmit: (draft: CommentDraft) => Promise<void>;
  onCancel?: () => void;
  children?: React.ReactNode; // 入力欄の上に出すもの
};

const removeButton =
  "absolute -top-2 -right-2 size-6 cursor-pointer rounded-full bg-white text-sm font-bold text-ink";

// 自分のコメントや返信を書く欄
const CommentForm: React.FC<Props> = (props) => {
  const { postId, label, autoFocus, onSubmit, onCancel, children } = props;
  const [text, setText] = useState("");
  const [sticker, setSticker] = useState<StickerView | null>(null);
  const [image, setImage] = useState<string | null>(null);
  const [quoted, setQuoted] = useState<Post | null>(null);
  const [picking, setPicking] = useState<"sticker" | "quote" | null>(null); // 開いている、選ぶ欄
  const [isSending, setIsSending] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const canSend =
    (!!text.trim() || !!sticker || !!image || !!quoted) && !isSending;
  const toggle = (kind: "sticker" | "quote") =>
    setPicking(picking === kind ? null : kind);

  const handleSubmit = async (e: React.SyntheticEvent) => {
    e.preventDefault();
    if (!canSend) return;
    setIsSending(true);
    setError(null);
    try {
      await onSubmit({
        text: text.trim(),
        ...(sticker && { sticker: sticker.id }),
        ...(image && { image }),
        ...(quoted && { quoteId: quoted.id }),
      });
      setText("");
      setSticker(null);
      setImage(null);
      setQuoted(null);
      setPicking(null);
    } catch (err) {
      setError(toMessage(err));
    } finally {
      setIsSending(false);
    }
  };

  return (
    <form onSubmit={handleSubmit} className="mt-3 space-y-2">
      {children}
      <MentionTextarea
        aria-label={label}
        placeholder={`${label}（@で呼びかけ）`}
        rows={2}
        value={text}
        autoFocus={autoFocus}
        maxLength={userLimits.comment}
        onValueChange={setText}
        className="field-sizing-content min-h-16"
      />
      {picking === "sticker" && (
        <StickerPicker
          onChoose={(chosen) => {
            setSticker(chosen);
            setPicking(null);
          }}
        />
      )}
      {picking === "quote" && (
        <PostPicker
          excludeId={postId}
          onChoose={(chosen) => {
            setQuoted(chosen);
            setPicking(null);
          }}
        />
      )}
      {quoted && (
        <div className="relative mr-2 rounded-xl border border-line bg-ink/40 px-3 py-2 text-sm">
          <p className="truncate text-mute">{quoted.author.name}の記事を引用</p>
          <p className="truncate font-bold">{quoted.title}</p>
          <button
            type="button"
            aria-label="引用をやめる"
            onClick={() => setQuoted(null)}
            className={removeButton}
          >
            ×
          </button>
        </div>
      )}
      {(image || sticker) && (
        <div className="flex flex-wrap items-end gap-5 pt-2">
          {image && (
            <span className="relative">
              <Image
                src={image}
                alt="これから付ける画像"
                width={96}
                height={96}
                unoptimized
                className="size-24 rounded-lg object-cover"
              />
              <button
                type="button"
                aria-label="画像をやめる"
                onClick={() => setImage(null)}
                className={removeButton}
              >
                ×
              </button>
            </span>
          )}
          {sticker && (
            <ChosenSticker sticker={sticker} onClear={() => setSticker(null)} />
          )}
        </div>
      )}
      <ErrorMessage message={error} />
      <div className="flex flex-wrap justify-end gap-2">
        <span className="mr-auto flex gap-1.5">
          <StickerButton
            isOpen={picking === "sticker"}
            onToggle={() => toggle("sticker")}
          />
          <ImageButton
            label="画像を付ける"
            isIconOnly
            onUploaded={([url]) => setImage(url)}
            onError={setError}
          />
          <button
            type="button"
            aria-label="ほかの記事を引用"
            aria-expanded={picking === "quote"}
            onClick={() => toggle("quote")}
            className={cn(
              subButton,
              picking === "quote" && "border-accent text-accent",
            )}
          >
            <FontAwesomeIcon icon={faQuoteRight} />
          </button>
        </span>
        {onCancel && (
          <button type="button" onClick={onCancel} className={subButton}>
            やめる
          </button>
        )}
        <button type="submit" disabled={!canSend} className={primaryButton}>
          {isSending ? "送信中..." : "送信"}
        </button>
      </div>
    </form>
  );
};

export default CommentForm;
