"use client";
import { useEffect, useState } from "react";
import Image from "next/image";
import { cn } from "cn";
import { FontAwesomeIcon } from "@fortawesome/react-fontawesome";
import { faFaceSmile } from "@fortawesome/free-solid-svg-icons";
import { useConfirm } from "@/app/_components/ConfirmProvider";
import StickerImage from "@/app/_components/StickerImage";
import { ErrorMessage, Loading } from "@/app/_components/Status";
import { primaryButton, subButton, textInput } from "@/app/_components/styles";
import {
  stickerLimits,
  type StickerItem,
  type StickerView,
} from "@/app/_types/Sticker";
import { apiFetch, toMessage } from "@/app/_utils/apiClient";
import { uploadSticker } from "@/app/_utils/uploadImage";
import { useApi } from "@/app/_utils/useApi";

type ButtonProps = { isOpen: boolean; onToggle: () => void };

// ステッカーを選ぶ欄を開け閉めするボタン
export const StickerButton: React.FC<ButtonProps> = ({ isOpen, onToggle }) => (
  <button
    type="button"
    aria-label="ステッカー・GIF"
    aria-expanded={isOpen}
    onClick={onToggle}
    className={cn(subButton, isOpen && "border-accent text-accent")}
  >
    <FontAwesomeIcon icon={faFaceSmile} />
  </button>
);

// これから貼るステッカー。× でやめられる
export const ChosenSticker: React.FC<{
  sticker: StickerView;
  onClear: () => void;
}> = ({ sticker, onClear }) => (
  <span className="relative inline-block">
    <StickerImage sticker={sticker} className="size-20" />
    <button
      type="button"
      aria-label="ステッカーをやめる"
      onClick={onClear}
      className="absolute -top-1 -right-2 size-6 cursor-pointer rounded-full bg-white text-sm font-bold text-ink"
    >
      ×
    </button>
  </span>
);

// 新しく登録する欄。画像を選ぶと、名前を付ける画面になる
const AddForm: React.FC<{
  onAdded: (list: StickerItem[], id: string) => void;
}> = ({ onAdded }) => {
  const [file, setFile] = useState<{ file: File; url: string } | null>(null);
  const [name, setName] = useState("");
  const [isSaving, setIsSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  // 見本のために作った住所は、使い終わったら片づける
  useEffect(() => {
    if (file) return () => URL.revokeObjectURL(file.url);
  }, [file]);

  const save = async () => {
    if (!file || !name.trim() || isSaving) return;
    setIsSaving(true);
    setError(null);
    try {
      const { id, stickers } = await uploadSticker(file.file, name.trim());
      setFile(null);
      setName("");
      onAdded(stickers, id);
    } catch (e) {
      setError(toMessage(e));
    } finally {
      setIsSaving(false);
    }
  };

  return (
    <div className="space-y-2">
      {file ? (
        <div className="flex items-center gap-2">
          <Image
            src={file.url}
            alt="登録する画像"
            width={56}
            height={56}
            unoptimized
            className="size-14 shrink-0 object-contain"
          />
          <input
            type="text"
            aria-label="ステッカーの名前"
            placeholder="名前（例: やったー）"
            value={name}
            maxLength={stickerLimits.name}
            autoFocus
            onChange={(e) => setName(e.target.value)}
            onKeyDown={(e) => {
              if (e.key !== "Enter" || e.nativeEvent.isComposing) return;
              e.preventDefault(); // コメントのほうを送らない
              save();
            }}
            className={cn(textInput, "min-w-0 flex-1")}
          />
          <button
            type="button"
            disabled={!name.trim() || isSaving}
            onClick={save}
            className={primaryButton}
          >
            {isSaving ? "登録中..." : "登録"}
          </button>
        </div>
      ) : (
        <label
          className={cn(
            subButton,
            "focus-within:outline-2 focus-within:outline-accent",
          )}
        >
          ＋ 画像・GIFを登録
          <input
            type="file"
            accept="image/*"
            onChange={(e) => {
              const chosen = e.target.files?.[0];
              e.target.value = ""; // 同じ画像をもう一度選べるようにする
              if (chosen) {
                setFile({ file: chosen, url: URL.createObjectURL(chosen) });
              }
              setError(null);
            }}
            className="sr-only"
          />
        </label>
      )}
      {file && (
        <p className="text-sm text-mute">
          登録すると、みんなが使えます。AIは名前を見て使い分けます。
        </p>
      )}
      <ErrorMessage message={error} />
    </div>
  );
};

// ステッカーを選ぶ欄
const StickerPicker: React.FC<{
  onChoose: (sticker: StickerView) => void;
}> = ({ onChoose }) => {
  const { data, setData, error } = useApi<StickerItem[]>("/api/stickers");
  const [deleteError, setDeleteError] = useState<string | null>(null);
  const confirm = useConfirm();

  const remove = async ({ id, name }: StickerItem) => {
    const message = `ステッカー「${name}」を消しますか？\nこれまでに貼ったところからも消えます。`;
    if (!(await confirm(message))) return;
    setDeleteError(null);
    try {
      setData(await apiFetch<StickerItem[]>(`/api/stickers/${id}`, "DELETE"));
    } catch (e) {
      setDeleteError(toMessage(e));
    }
  };

  return (
    <div className="w-full min-w-0 space-y-3 rounded-xl border border-line bg-panel p-3">
      <ErrorMessage message={error ?? deleteError} />
      {!data && !error && <Loading />}
      {data && (
        <ul className="grid max-h-64 grid-cols-[repeat(auto-fill,minmax(4.5rem,1fr))] gap-1 overflow-y-auto">
          {data.map((sticker) => (
            <li key={sticker.id} className="relative">
              <button
                type="button"
                aria-label={sticker.name}
                title={sticker.name}
                onClick={() => onChoose(sticker)}
                className="flex w-full cursor-pointer justify-center rounded-lg p-1 hover:bg-line"
              >
                <Image
                  src={sticker.url}
                  alt=""
                  width={72}
                  height={72}
                  unoptimized
                  loading="lazy"
                  className="size-16 object-contain"
                />
              </button>
              {sticker.canDelete && (
                <button
                  type="button"
                  aria-label={`ステッカー「${sticker.name}」を消す`}
                  onClick={() => remove(sticker)}
                  className="absolute top-0 right-0 size-6 cursor-pointer rounded-full border border-line bg-ink text-sm text-mute hover:text-fog"
                >
                  ×
                </button>
              )}
            </li>
          ))}
        </ul>
      )}
      <AddForm
        onAdded={(list, id) => {
          setData(list);
          const added = list.find((s) => s.id === id);
          if (added) onChoose(added); // 登録したら、そのまま使う
        }}
      />
    </div>
  );
};

export default StickerPicker;
