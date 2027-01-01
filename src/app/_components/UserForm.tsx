"use client";
import { useState } from "react";
import Link from "next/link";
import { cn } from "cn";
import Avatar from "@/app/_components/Avatar";
import { ErrorMessage } from "@/app/_components/Status";
import { primaryButton, subButton, textInput } from "@/app/_components/styles";
import {
  appearances,
  userIcons,
  userLimits,
  type Appearance,
  type GuestProfile,
  type UserInput,
  type UserRequest,
  type UserWithCount,
} from "@/app/_types/User";
import { toMessage } from "@/app/_utils/apiClient";
import DescribeBox from "@/app/_components/DescribeBox";
import GroupFields from "@/app/_components/GroupFields";
import IconFields from "@/app/_components/IconFields";
import RelationFields from "@/app/_components/RelationFields";
import { useApi } from "@/app/_utils/useApi";
import { groupNames, isSameGroup } from "@/lib/groups";
import { validateUser } from "@/lib/validators";

type Props = {
  initial: UserInput;
  submitLabel: string;
  backHref: string;
  userId?: string; // 編集のときだけ、本人のID
  onSubmit: (input: UserRequest) => Promise<void>;
};

// ユーザーの追加と編集の両方で使うフォーム
const UserForm: React.FC<Props> = (props) => {
  const { initial, submitLabel, backHref, userId, onSubmit } = props;
  const { data: users } = useApi<UserWithCount[]>("/api/users");
  const { data: guests } = useApi<GuestProfile[]>("/api/guests");
  const [input, setInput] = useState(initial);
  // 所属を変えた、ほかのユーザー (ユーザーのID → 新しい所属)
  const [changed, setChanged] = useState<Record<string, string[]>>({});
  // 相手から見た、この人との関係 (相手のID → 新しい関係)
  const [backs, setBacks] = useState<Record<string, string>>({});
  const [error, setError] = useState<string | null>(null);
  const [isSaving, setIsSaving] = useState(false);
  const change = (patch: Partial<UserInput>) => {
    setInput((prev) => ({ ...prev, ...patch }));
    setError(null);
  };

  const saved = users?.filter((u) => u.id !== userId) ?? [];
  const others = saved.map((u) => ({
    ...u,
    groups: changed[u.id] ?? u.groups,
  }));
  const changeOther = (id: string, groups: string[]) => {
    const before = saved.find((u) => u.id === id)?.groups ?? [];
    const isSame =
      before.length === groups.length &&
      before.every((g) => groups.includes(g));
    setChanged(({ [id]: _, ...rest }) =>
      isSame ? rest : { ...rest, [id]: groups },
    );
    setError(null);
  };
  // 相手が自分で書いてある関係。自動で付いたものは数えない
  const savedBack = (id: string) =>
    saved
      .find((u) => u.id === id)
      ?.relations.find((r) => r.userId === userId && !r.auto)?.label ?? "";
  const back = {
    myName: input.name.trim() || "この人",
    labelOf: (id: string) => backs[id] ?? savedBack(id),
    onChange: (id: string, label: string) => {
      setBacks((prev) => ({ ...prev, [id]: label }));
      setError(null);
    },
  };
  // 書いたあとで欄が消えた人 (所属を外した、関係を消したなど) の分は送らない
  const changedBacks = others.filter((u) => {
    if (back.labelOf(u.id).trim() === savedBack(u.id)) return false;
    const relation = input.relations.find((r) => r.userId === u.id);
    return (
      isSameGroup(u, input) ||
      (!!relation && (relation.mutual !== false || !!savedBack(u.id)))
    );
  });
  const changedNames = others.filter((u) => changed[u.id]).map((u) => u.name);

  const handleSubmit = async (e: React.SyntheticEvent) => {
    e.preventDefault();
    const message = validateUser(input);
    setError(message);
    if (message) return;
    setIsSaving(true);
    try {
      await onSubmit({
        ...input,
        others: Object.entries(changed).map(([id, groups]) => ({
          userId: id,
          groups,
        })),
        backs: changedBacks.map(({ id }) => ({
          userId: id,
          label: back.labelOf(id),
        })),
      });
    } catch (err) {
      setError(toMessage(err));
      setIsSaving(false);
    }
  };

  return (
    <form onSubmit={handleSubmit} noValidate className="space-y-5">
      <div className="flex items-center gap-4">
        <Avatar
          icon={input.icon}
          color={input.color}
          image={input.image}
          size="lg"
        />
        <div className="min-w-0 flex-1">
          <label htmlFor="user-name" className="mb-1 block font-bold">
            名前
          </label>
          <input
            id="user-name"
            type="text"
            value={input.name}
            maxLength={userLimits.name}
            onChange={(e) => change({ name: e.target.value })}
            className={textInput}
          />
        </div>
      </div>

      <IconFields
        icons={userIcons}
        value={input}
        onChange={change}
        onError={setError}
      />

      <DescribeBox
        name={input.name}
        current={{ style: input.style, topic: input.topic }}
        onFill={(made) =>
          // 名前は、まだ空のときだけ入れる
          change({ ...made, name: input.name.trim() || made.name })
        }
        onUndo={(before) => change(before)}
      />

      <div>
        <label htmlFor="user-style" className="mb-1 block font-bold">
          性格と口調
        </label>
        <textarea
          id="user-style"
          rows={5}
          value={input.style}
          maxLength={userLimits.style}
          placeholder="例: のんびり屋。タメ口で、だじゃれをよく言う"
          onChange={(e) => change({ style: e.target.value })}
          className={cn(textInput, "field-sizing-content min-h-32")}
        />
        <p className="text-sm text-mute">
          {input.style.length} / {userLimits.style}文字
        </p>
      </div>

      <div>
        <label htmlFor="user-topic" className="mb-1 block font-bold">
          好きなもの（なくてもOK）
        </label>
        <input
          id="user-topic"
          type="text"
          value={input.topic}
          maxLength={userLimits.topic}
          placeholder="例: 星座、ゲーム、甘いもの"
          onChange={(e) => change({ topic: e.target.value })}
          className={textInput}
        />
      </div>

      <div>
        <label htmlFor="user-appear" className="mb-1 block font-bold">
          登場のしかた
        </label>
        <select
          id="user-appear"
          value={input.appear}
          onChange={(e) => change({ appear: e.target.value as Appearance })}
          className={textInput}
        >
          {Object.entries(appearances).map(([key, label]) => (
            <option key={key} value={key}>
              {label}
            </option>
          ))}
        </select>
        {input.appear !== "normal" && (
          <p className="mt-1 text-sm text-mute">
            自動の投稿・リアクション・コメント・DMはしません。「今すぐ投稿してもらう」と、こちらから送ったDMには応えます。
            {input.appear === "fight" &&
              "住人どうしが言い合いになると、呼ばれることがあります。呼んだ人の味方とは限らず、どちらが正しいかを判断して、反論か仲裁をします。"}
          </p>
        )}
      </div>

      <div>
        <label htmlFor="user-bio" className="mb-1 block font-bold">
          自己紹介（空なら本人が書く）
        </label>
        <textarea
          id="user-bio"
          rows={2}
          value={input.bio}
          maxLength={userLimits.bio}
          placeholder="プロフィールに出る文です"
          onChange={(e) => change({ bio: e.target.value })}
          className={cn(textInput, "field-sizing-content")}
        />
      </div>

      <p className="text-sm text-mute">
        何を投稿するかは、本人が自由に決めます。
      </p>

      <section>
        <h2 className="mb-2 font-bold">所属（なくてもOK）</h2>
        <GroupFields
          users={others}
          savedNames={groupNames(saved)}
          onChangeOther={changeOther}
          groups={input.groups}
          relations={input.relations}
          back={back}
          onChange={change}
        />
      </section>

      <details
        open={initial.relations.length > 0}
        className="rounded-2xl border border-line px-4 py-3"
      >
        <summary className="cursor-pointer font-bold">
          詳細設定：そのほかの人との関係
        </summary>
        <RelationFields
          users={others}
          hiddenIds={others
            .filter((u) => isSameGroup(u, input))
            .map((u) => u.id)}
          guests={guests ?? []}
          relations={input.relations}
          back={back}
          userId={userId}
          onChange={(relations) => change({ relations })}
        />
      </details>

      {changedNames.length > 0 && (
        <p className="rounded-xl border border-accent/40 px-3 py-2 text-sm">
          保存すると、{changedNames.join("、")}の所属も変わります。
        </p>
      )}
      {changedBacks.length > 0 && (
        <p className="rounded-xl border border-accent/40 px-3 py-2 text-sm">
          保存すると、{changedBacks.map((u) => u.name).join("、")}
          から見た関係も変わります。
        </p>
      )}
      <ErrorMessage message={error} />
      <div className="flex gap-2">
        <button type="submit" disabled={isSaving} className={primaryButton}>
          {isSaving ? "保存中..." : submitLabel}
        </button>
        <Link href={backHref} className={subButton}>
          戻る
        </Link>
      </div>
    </form>
  );
};

export default UserForm;
