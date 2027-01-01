"use client";
import { useState } from "react";
import { cn } from "cn";
import Avatar from "@/app/_components/Avatar";
import BackField, { type Back } from "@/app/_components/BackField";
import { subButton, textInput } from "@/app/_components/styles";
import {
  userLimits,
  type Relation,
  type UserWithCount,
} from "@/app/_types/User";
import { cleanGroupName, groupNames } from "@/lib/groups";

type Props = {
  users: UserWithCount[]; // 本人は除く。まだ保存していない変更も入っている
  savedNames: string[]; // 保存してある所属の名前 (全員を外しても、欄を残すため)
  onChangeOther: (userId: string, groups: string[]) => void;
  groups: string[];
  relations: Relation[];
  back: Back;
  onChange: (patch: { groups?: string[]; relations?: Relation[] }) => void;
};

// ほかのユーザーを、この所属に入れたり外したりするボタン
const MemberButtons: React.FC<
  Pick<Props, "users" | "onChangeOther"> & { name: string }
> = ({ users, onChangeOther, name }) => (
  <div
    role="group"
    aria-label={`${name}のメンバー`}
    className="mt-2 flex flex-wrap gap-1.5"
  >
    {users.map((user) => {
      const isIn = user.groups.includes(name);
      const isFull = !isIn && user.groups.length >= userLimits.groups;
      return (
        <button
          key={user.id}
          type="button"
          aria-pressed={isIn}
          disabled={!user.canEdit || isFull}
          title={
            !user.canEdit
              ? "変えられるのは、自分が作ったユーザーだけです"
              : isFull
                ? `所属は1人${userLimits.groups}つまでです`
                : undefined
          }
          onClick={() =>
            onChangeOther(
              user.id,
              isIn
                ? user.groups.filter((g) => g !== name)
                : [...user.groups, name],
            )
          }
          className={cn(
            "cursor-pointer rounded-full border px-2.5 py-1 text-sm transition disabled:cursor-not-allowed disabled:opacity-40",
            isIn
              ? "border-accent/60 bg-accent/15 font-bold text-accent"
              : "border-line text-mute hover:border-mute",
          )}
        >
          {isIn ? "✓ " : "＋ "}
          {user.name}
        </button>
      );
    })}
  </div>
);

// 所属を選び、同じ所属の人それぞれへの接し方を書く欄
const GroupFields: React.FC<Props> = (props) => {
  const {
    users,
    savedNames,
    onChangeOther,
    groups,
    relations,
    back,
    onChange,
  } = props;
  const [newName, setNewName] = useState("");
  const names = [...new Set([...savedNames, ...groupNames(users), ...groups])];
  const otherNames = names.filter((name) => !groups.includes(name));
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
              名前を押すと、ほかの人もこの所属に入れたり外したりできます。
            </p>
            <MemberButtons
              name={name}
              users={users}
              onChangeOther={onChangeOther}
            />
            {shown.length > 0 && (
              <p className="mt-4 text-sm text-mute">
                仲間への接し方や呼び方を、両方の側から書けます。空なら「同じ所属の仲間」としてだけ扱います。
              </p>
            )}
            {shown.map((user) => {
              const relation = relations.find((r) => r.userId === user.id);
              return (
                <div key={user.id} className="mt-4 space-y-2">
                  <label className="block">
                    <span className="mb-1 flex items-center gap-1 text-sm font-bold">
                      <span className="-my-2 -ml-1.5 scale-70">
                        <Avatar
                          icon={user.icon}
                          color={user.color}
                          image={user.image}
                        />
                      </span>
                      {back.myName} → {user.name}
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
                  <BackField other={user} relation={relation} back={back} />
                </div>
              );
            })}
          </section>
        );
      })}

      {otherNames.length > 0 && (
        <details className="rounded-2xl border border-line p-3">
          <summary className="cursor-pointer text-sm font-bold">
            この人が入っていない所属のメンバーも編集する
          </summary>
          {otherNames.map((name) => (
            <div key={name} className="mt-3">
              <h3 className="text-sm font-bold">{name}</h3>
              <MemberButtons
                name={name}
                users={users}
                onChangeOther={onChangeOther}
              />
            </div>
          ))}
        </details>
      )}
    </div>
  );
};

export default GroupFields;
