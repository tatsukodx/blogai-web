"use client";
import { useState } from "react";
import { useConfirm } from "@/app/_components/ConfirmProvider";
import { dangerButton } from "@/app/_components/styles";
import { apiFetch, toMessage } from "@/app/_utils/apiClient";

type Props = {
  url: string; // DELETE を送る API
  confirmMessage: string;
  onDeleted: () => void;
  onError: (message: string) => void;
  className?: string; // 見た目を変えたいとき
};

// 確認してから削除するボタン (記事とカテゴリで共通)
const DeleteButton: React.FC<Props> = (props) => {
  const { url, confirmMessage, onDeleted, onError, className } = props;
  const confirm = useConfirm();
  const [isDeleting, setIsDeleting] = useState(false);

  const handleClick = async () => {
    if (!(await confirm(confirmMessage))) return;
    setIsDeleting(true);
    try {
      await apiFetch(url, "DELETE");
      onDeleted();
    } catch (e) {
      onError(toMessage(e));
      setIsDeleting(false);
    }
  };

  return (
    <button
      type="button"
      onClick={handleClick}
      disabled={isDeleting}
      className={className ?? dangerButton}
    >
      {isDeleting ? "削除中..." : "削除"}
    </button>
  );
};

export default DeleteButton;
