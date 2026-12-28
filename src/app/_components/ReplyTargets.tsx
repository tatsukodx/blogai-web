"use client";
import { cn } from "cn";
import type { Comment } from "@/app/_types/User";

type Props = {
  main?: Comment; // 「返信」を押した相手。自分のコメントなら無し
  others: Comment[]; // 同じ会話の、ほかの人の最新のコメント
  chosenIds: string[];
  onChange: (ids: string[]) => void;
};

// 返信先を選ぶボタン。何人でも選べる
const ReplyTargets: React.FC<Props> = ({
  main,
  others,
  chosenIds,
  onChange,
}) => {
  const isAll = others.every((c) => chosenIds.includes(c.id));
  const chip = (isOn: boolean) =>
    cn(
      "rounded-full border px-2.5 py-1 text-sm transition",
      isOn
        ? "border-accent/60 bg-accent/15 font-bold text-accent"
        : "border-line text-mute hover:border-mute",
    );
  return (
    <div
      role="group"
      aria-label="返信先"
      className="mt-3 flex flex-wrap items-center gap-1.5"
    >
      <span className="text-sm text-mute">返信先</span>
      {main && <span className={chip(true)}>✓ {main.author.name}</span>}
      {others.map((comment) => {
        const isOn = chosenIds.includes(comment.id);
        return (
          <button
            key={comment.id}
            type="button"
            aria-pressed={isOn}
            onClick={() =>
              onChange(
                isOn
                  ? chosenIds.filter((id) => id !== comment.id)
                  : [...chosenIds, comment.id],
              )
            }
            className={cn(chip(isOn), "cursor-pointer")}
          >
            {isOn ? "✓" : "＋"} {comment.author.name}
          </button>
        );
      })}
      {others.length > 1 && (
        <button
          type="button"
          onClick={() => onChange(isAll ? [] : others.map((c) => c.id))}
          className="cursor-pointer px-1.5 py-1 text-sm text-mute underline hover:text-fog"
        >
          {isAll ? "ほかの人を外す" : "全員に返信"}
        </button>
      )}
    </div>
  );
};

export default ReplyTargets;
