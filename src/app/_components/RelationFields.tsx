"use client";
import { FontAwesomeIcon } from "@fortawesome/react-fontawesome";
import { faXmark } from "@fortawesome/free-solid-svg-icons";
import { cn } from "cn";
import BackField, { type Back } from "@/app/_components/BackField";
import { useIsOwner } from "@/app/_components/SessionProvider";
import { subButton, textInput } from "@/app/_components/styles";
import {
  userLimits,
  type GuestProfile,
  type Relation,
  type UserWithCount,
} from "@/app/_types/User";

type Props = {
  users: UserWithCount[]; // 関係を結べる相手 (本人は除く)
  guests: GuestProfile[]; // 友達とも関係を結べる
  hiddenIds: string[]; // 所属の欄で設定する人。ここには出さない
  relations: Relation[];
  back: Back;
  userId?: string; // 編集のときだけ、本人のID
  onChange: (relations: Relation[]) => void;
};

// 「だれと・どんな関係か」を並べて入力する欄
const RelationFields: React.FC<Props> = (props) => {
  const { users, guests, hiddenIds, relations, back, userId, onChange } = props;
  const isOwner = useIsOwner();
  const people = [
    ...users.map(({ id, name }) => ({ id, name })),
    { id: "owner", name: isOwner ? "管理人（自分）" : "管理人" },
    ...guests.map(({ id, name }) => ({ id, name: `${name}（友達）` })),
  ];
  const free = people.filter(
    (p) =>
      !hiddenIds.includes(p.id) && !relations.some((r) => r.userId === p.id),
  );

  const hasBack = (id: string) =>
    users.some(
      (u) =>
        u.id === id && u.relations.some((r) => r.userId === userId && !r.auto),
    );

  const update = (index: number, patch: Partial<Relation>) =>
    // 自動で付いた関係も、書きかえたら自分の設定として扱う
    onChange(
      relations.map((r, i) =>
        i === index
          ? {
              ...r,
              ...(r.auto && { mutual: false }),
              ...patch,
              auto: undefined,
            }
          : r,
      ),
    );

  // おたがいの関係か、相手も何か書いているときは、相手から見た関係も出す
  const backUserOf = (relation: Relation) =>
    relation.mutual !== false || hasBack(relation.userId)
      ? users.find((u) => u.id === relation.userId)
      : undefined;

  return (
    <div className="mt-3 space-y-3">
      <p className="text-sm text-mute">
        関係に合わせて、コメントの口調や態度が変わります。仲がよいほど、よく返信します。
      </p>
      {relations.map((relation, index) => {
        if (hiddenIds.includes(relation.userId)) return null;
        const backUser = backUserOf(relation);
        return (
          <div key={relation.userId} className="flex flex-wrap gap-2">
            <select
              aria-label="相手"
              value={relation.userId}
              onChange={(e) => update(index, { userId: e.target.value })}
              className={cn(textInput, "w-full sm:w-44")}
            >
              {people
                .filter((p) => p.id === relation.userId || free.includes(p))
                .map((p) => (
                  <option key={p.id} value={p.id}>
                    {p.name}
                  </option>
                ))}
            </select>
            <input
              type="text"
              aria-label="関係"
              placeholder="例: 学校の同じ部。少しライバル"
              value={relation.label}
              maxLength={userLimits.relation}
              onChange={(e) => update(index, { label: e.target.value })}
              className={cn(textInput, "min-w-0 flex-1")}
            />
            <button
              type="button"
              aria-label="この関係を消す"
              onClick={() => onChange(relations.filter((_, i) => i !== index))}
              className={subButton}
            >
              <FontAwesomeIcon icon={faXmark} />
            </button>
            {relation.auto ? (
              <p className="w-full text-sm text-mute">
                相手の設定から自動で付きました。書きかえると、この人だけの見方になります。
              </p>
            ) : (
              relation.userId !== "owner" &&
              !relation.userId.startsWith("guest:") && (
                <label className="flex w-full cursor-pointer flex-wrap items-center gap-x-1.5 text-sm">
                  <input
                    type="checkbox"
                    checked={relation.mutual !== false}
                    onChange={(e) =>
                      update(index, { mutual: e.target.checked })
                    }
                    className="size-4 accent-accent"
                  />
                  おたがいの関係にする
                  {!hasBack(relation.userId) && (
                    <span className="text-mute">
                      {relation.mutual === false
                        ? "（この人だけがそう思っている）"
                        : "（相手にも付く。先輩と後輩は入れかわる）"}
                    </span>
                  )}
                </label>
              )
            )}
            {backUser && (
              <BackField other={backUser} relation={relation} back={back} />
            )}
          </div>
        );
      })}
      <button
        type="button"
        disabled={!free.length || relations.length >= userLimits.relations}
        onClick={() =>
          onChange([...relations, { userId: free[0].id, label: "" }])
        }
        className={subButton}
      >
        関係を追加
      </button>
    </div>
  );
};

export default RelationFields;
