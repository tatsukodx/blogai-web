"use client";
import { createContext, useContext, useEffect, useRef, useState } from "react";
import { dangerButton, subButton } from "@/app/_components/styles";

type Confirm = (message: string, okLabel?: string) => Promise<boolean>;
type Question = {
  message: string;
  okLabel: string;
  answer: (isOk: boolean) => void;
};

const ConfirmContext = createContext<Confirm>(async () => false);

// 「本当に消しますか？」を聞く関数。OK なら true を返す
// ブラウザ標準の window.confirm は、アプリ内のブラウザ (LINE など) で出ないことがあるので使わない
export const useConfirm = () => useContext(ConfirmContext);

export const ConfirmProvider: React.FC<{ children: React.ReactNode }> = ({
  children,
}) => {
  const [question, setQuestion] = useState<Question | null>(null);
  const dialogRef = useRef<HTMLDialogElement>(null);

  // 関数を毎回作り直さないよう、最初の1回だけ作る
  const [confirm] = useState(
    (): Confirm =>
      (message, okLabel = "削除する") =>
        new Promise<boolean>((answer) =>
          setQuestion({ message, okLabel, answer }),
        ),
  );

  useEffect(() => {
    if (question) dialogRef.current?.showModal();
  }, [question]);

  const close = (isOk: boolean) => {
    question?.answer(isOk);
    setQuestion(null);
  };

  return (
    <ConfirmContext value={confirm}>
      {children}
      {question && (
        <dialog
          ref={dialogRef}
          aria-label="確認"
          // Esc キーやスマホの「戻る」で閉じたとき
          onCancel={(e) => {
            e.preventDefault();
            close(false);
          }}
          // 枠の外側を押したとき
          onClick={(e) => {
            if (e.target === e.currentTarget) close(false);
          }}
          className="m-auto w-[calc(100%-2rem)] max-w-sm rounded-2xl border border-line bg-panel p-0 text-fog backdrop:bg-black/60"
        >
          <div className="p-5">
            <p className="break-words whitespace-pre-line">
              {question.message}
            </p>
            <div className="mt-5 flex justify-end gap-2">
              <button
                type="button"
                onClick={() => close(false)}
                className={subButton}
              >
                やめる
              </button>
              <button
                type="button"
                onClick={() => close(true)}
                className={dangerButton}
              >
                {question.okLabel}
              </button>
            </div>
          </div>
        </dialog>
      )}
    </ConfirmContext>
  );
};
