"use client";
import { useState } from "react";
import IconFields from "@/app/_components/IconFields";
import { ErrorMessage } from "@/app/_components/Status";
import { primaryButton, subButton, textInput } from "@/app/_components/styles";
import {
  profileLimits,
  type UserColor,
  type UserIcon,
} from "@/app/_types/User";
import { toMessage } from "@/app/_utils/apiClient";

type AnyIcon = UserIcon | "owner" | "unknown";
type DraftOf<Icon> = {
  name: string;
  bio: string;
  icon: Icon;
  color: UserColor;
  image: string | null;
};

type Props<Icon extends AnyIcon, Draft extends DraftOf<Icon>> = {
  icons: readonly Icon[]; // 選べるアイコン
  nameLimit: number;
  draft: Draft; // 編集中の内容。上のカードにも映すので、親が持つ
  onChange: (patch: Partial<Draft>) => void;
  onSave: () => Promise<void>;
  onCancel: () => void;
};

// プロフィールの編集フォーム。管理人と友達で共通
const ProfileForm = <Icon extends AnyIcon, Draft extends DraftOf<Icon>>(
  props: Props<Icon, Draft>,
) => {
  const { icons, nameLimit, draft, onChange, onSave, onCancel } = props;
  const [saveError, setSaveError] = useState<string | null>(null);
  const [isSaving, setIsSaving] = useState(false);

  const change = (patch: Partial<Draft>) => {
    onChange(patch);
    setSaveError(null);
  };

  const handleSubmit = async (e: React.SyntheticEvent) => {
    e.preventDefault();
    setIsSaving(true);
    setSaveError(null);
    try {
      await onSave();
    } catch (err) {
      setSaveError(toMessage(err));
      setIsSaving(false);
    }
  };

  return (
    <form onSubmit={handleSubmit} className="mt-4 space-y-5">
      <div>
        <label htmlFor="name" className="mb-1 block font-bold">
          名前
        </label>
        <input
          id="name"
          type="text"
          value={draft.name}
          maxLength={nameLimit}
          onChange={(e) => change({ name: e.target.value } as Partial<Draft>)}
          className={textInput}
        />
      </div>
      <div>
        <label htmlFor="bio" className="mb-1 block font-bold">
          自己紹介
        </label>
        <textarea
          id="bio"
          rows={4}
          value={draft.bio}
          maxLength={profileLimits.bio}
          onChange={(e) => change({ bio: e.target.value } as Partial<Draft>)}
          className={textInput}
        />
      </div>
      <IconFields
        icons={icons}
        value={draft}
        onChange={(patch) => change(patch as Partial<Draft>)}
        onError={setSaveError}
      />
      <ErrorMessage message={saveError} />
      <div className="flex gap-2">
        <button type="submit" disabled={isSaving} className={primaryButton}>
          {isSaving ? "保存中..." : "保存"}
        </button>
        <button type="button" onClick={onCancel} className={subButton}>
          やめる
        </button>
      </div>
    </form>
  );
};

export default ProfileForm;
