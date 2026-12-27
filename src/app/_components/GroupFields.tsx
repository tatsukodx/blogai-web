"use client";
import { useState } from "react";
import { cn } from "cn";
import Avatar from "@/app/_components/Avatar";
import { subButton, textInput } from "@/app/_components/styles";
import { userLimits, type Relation, type User } from "@/app/_types/User";
import { cleanGroupName, groupNames } from "@/lib/groups";

type Props = {
  users: User[]; // 本人は除く
  groups: string[];
  relations: Relation[];
  onChange: (patch: { groups?: string[]; relations?: Relation[] }) => void;
};

// 所属を選び、同じ所属の人それぞれへの接し方を書く欄
const GroupFields: React.FC<Props> = (props) => {
  const { users, groups, relations, onChange } = props;
  const [newName, setNewName] = useState("");
  const names = [...new Set([...groupNames(users), ...groups])];
  const isFull = groups.length >= userLimits.groups;

  const toggle = (name: string) =>
    onChange({
      groups: groups.includes(name)
        ? groups.filter((g) => g !== name)
        : [...groups, name],
    });

  const add = () => {
    const name = cleanGroupName(newName);
    if (!name || isFull) return;
    if (!groups.includes(name)) toggle(name);
    setNewName("");
  };

  // 空にしたら設定なし。書いたことは、この人からの見方としてだけ保存する
  const setLabel = (userId: string, label: string) => {
    const current = relations.find((r) => r.userId === userId);
    const next: Relation = {
      userId,
      label,
      ...((!current || current.auto || current.mutual === false) && {
        mutual: false,
      }),
    };
    onChange({
      relations: !label
        ? relations.filter((r) => r.userId !== userId)
        : current
          ? relations.map((r) => (r.userId === userId ? next : r))
          : [...relations, next],
    });
  };

  return (
    <div className="space-y-4">
      {names.length > 0 && (
        <div className="flex flex-wrap gap-2">
          {names.map((name) => {
            const isOn = groups.includes(name);
            return (
              <button
                key={name}
                type="button"
                aria-pressed={isOn}
                disabled={!isOn && isFull}
                onClick={() => toggle(name)}
                className={cn(
                  "cursor-pointer rounded-full border px-3 py-1 text-sm font-bold transition disabled:cursor-not-allowed disabled:opacity-40",
                  isOn
                    ? "border-accent bg-accent text-ink"
                    : "border-line text-mute hover:border-mute",
                )}
              >
                {name}
              </button>
            );
          })}
        </div>
      )}
      <div className="flex gap-2">
        <input
          type="text"
          aria-label="新しい所属の名前"
          placeholder="新しい所属（例: アビドス対策委員会）"
          value={newName}
          maxLength={userLimits.group}
          disabled={isFull}
          onChange={(e) => setNewName(e.target.value)}
          onKeyDown={(e) => {
            // 変換を決める Enter では追加しない
            if (e.key !== "Enter" || e.nativeEvent.isComposing) return;
            e.preventDefault();
            add();
          }}
          className={cn(textInput, "min-w-0 flex-1")}
        />
        <button
          type="button"
          disabled={isFull || !cleanGroupName(newName)}
          onClick={add}
          className={subButton}
        >
          作る
        </button>
      </div>
      {isFull && (
        <p className="text-sm text-mute">
          所属は1人{userLimits.groups}つまでです。
        </p>
      )}

      {groups.map((name, i) => {
        const members = users.filter((u) => u.groups.includes(name));
        // 前の所属にも出てきた人は、2回出さない
        const shown = members.filter(
          (u) => !u.groups.some((g) => groups.slice(0, i).includes(g)),
        );
        return (
          <section key={name} className="rounded-2xl border border-line p-3">
            <h3 className="font-bold">{name}</h3>
            <p className="text-sm text-mute">
              {members.length === 0
                ? "まだほかの人がいません。ほかのユーザーの編集画面でも、この所属を選んでください。"
                : "仲間への接し方や呼び方を書けます。空なら「同じ所属の仲間」としてだけ扱います。"}
            </p>
            {shown.map((user) => {
              const relation = relations.find((r) => r.userId === user.id);
              return (
                <label key={user.id} className="mt-3 block">
                  <span className="mb-1 flex items-center gap-1 text-sm font-bold">
                    <span className="-my-2 -ml-1.5 scale-70">
                      <Avatar
                        icon={user.icon}
                        color={user.color}
                        image={user.image}
                      />
                    </span>
                    {user.name}
                    {relation?.auto && (
                      <span className="ml-1 font-normal text-mute">
                        （相手の設定から自動）
                      </span>
                    )}
                  </span>
                  <input
                    type="text"
                    aria-label={`${user.name}への設定`}
                    placeholder="例: 後輩。「ちゃん」付けで呼び、よくからかう"
                    value={relation?.label ?? ""}
                    maxLength={userLimits.relation}
                    onChange={(e) => setLabel(user.id, e.target.value)}
                    className={textInput}
                  />
                </label>
              );
            })}
          </section>
        );
      })}
    </div>
  );
};

export default GroupFields;
