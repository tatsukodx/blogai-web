"use client";
import { textInput } from "@/app/_components/styles";
import {
  userLimits,
  type Relation,
  type UserWithCount,
} from "@/app/_types/User";
import { mirrorLabel } from "@/lib/relations";

// 相手から見た関係を、この画面で一緒に書くために渡すもの
export type Back = {
  myName: string; // 編集している本人の名前
  labelOf: (userId: string) => string;
  onChange: (userId: string, label: string) => void;
};

type Props = {
  other: UserWithCount;
  relation: Relation | undefined; // 本人から見た、相手との関係
  back: Back;
};

// 「相手 → 本人」の関係を書く欄
const BackField: React.FC<Props> = ({ other, relation, back }) => {
  // 空のときに、相手に自動で付く関係
  const auto =
    relation && !relation.auto && relation.mutual !== false
      ? mirrorLabel(relation.label)
      : "";
  return (
    <label className="block w-full">
      <span className="mb-1 block text-sm text-mute">
        {other.name} → {back.myName}
        {!other.canEdit && "（作った人だけが変えられます）"}
      </span>
      <input
        type="text"
        aria-label={`${other.name}から見た関係`}
        placeholder={
          auto ? `空なら「${auto}」` : `${other.name}からどう思っているか`
        }
        value={back.labelOf(other.id)}
        maxLength={userLimits.relation}
        disabled={!other.canEdit}
        onChange={(e) => back.onChange(other.id, e.target.value)}
        className={`${textInput} disabled:opacity-50`}
      />
    </label>
  );
};

export default BackField;
