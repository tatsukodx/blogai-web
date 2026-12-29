"use client";
import { useState } from "react";
import MentionTextarea from "@/app/_components/MentionTextarea";
import StickerPicker, {
  ChosenSticker,
  StickerButton,
} from "@/app/_components/StickerPicker";
import { ErrorMessage } from "@/app/_components/Status";
import { primaryButton, subButton } from "@/app/_components/styles";
import type { StickerView } from "@/app/_types/Sticker";
import { userLimits } from "@/app/_types/User";
import { toMessage } from "@/app/_utils/apiClient";

type Props = {
  label: string;
  autoFocus?: boolean;
  onSubmit: (text: string, stickerId?: string) => Promise<void>;
  onCancel?: () => void;
  children?: React.ReactNode; // 入力欄の上に出すもの
};

// 自分のコメントや返信を書く欄
const CommentForm: React.FC<Props> = (props) => {
  const { label, autoFocus, onSubmit, onCancel, children } = props;
  const [text, setText] = useState("");
  const [sticker, setSticker] = useState<StickerView | null>(null);
  const [isPicking, setIsPicking] = useState(false); // ステッカーを選ぶ欄を開いているか
  const [isSending, setIsSending] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const canSend = (!!text.trim() || !!sticker) && !isSending;

  const handleSubmit = async (e: React.SyntheticEvent) => {
    e.preventDefault();
    if (!canSend) return;
    setIsSending(true);
    setError(null);
    try {
      await onSubmit(text.trim(), sticker?.id);
      setText("");
      setSticker(null);
      setIsPicking(false);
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
      {isPicking && (
        <StickerPicker
          onChoose={(chosen) => {
            setSticker(chosen);
            setIsPicking(false);
          }}
        />
      )}
      {sticker && (
        <ChosenSticker sticker={sticker} onClear={() => setSticker(null)} />
      )}
      <ErrorMessage message={error} />
      <div className="flex justify-end gap-2">
        <span className="mr-auto">
          <StickerButton
            isOpen={isPicking}
            onToggle={() => setIsPicking(!isPicking)}
          />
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
