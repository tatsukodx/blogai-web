"use client";
import { useState } from "react";
import Link from "next/link";
import { cn } from "cn";
import { useConfirm } from "@/app/_components/ConfirmProvider";
import { ErrorMessage, Loading } from "@/app/_components/Status";
import {
  dangerButton,
  primaryButton,
  subButton,
  textInput,
} from "@/app/_components/styles";
import { userLimits, type UserWithCount } from "@/app/_types/User";
import { apiFetch, toMessage } from "@/app/_utils/apiClient";
import { useApi } from "@/app/_utils/useApi";
import { cleanGroupName, groupHref, groupNames } from "@/lib/groups";

const api = "/api/admin/groups";

const Page: React.FC = () => {
  const { data: users, setData, error } = useApi<UserWithCount[]>("/api/users");
  const confirm = useConfirm();
  const [editing, setEditing] = useState<string | null>(null); // 名前を変えている所属
  const [newName, setNewName] = useState("");
  const [isSaving, setIsSaving] = useState(false);
  const [actionError, setActionError] = useState<string | null>(null);

  const names = groupNames(users ?? []);
  const membersOf = (name: string) =>
    (users ?? []).filter((u) => u.groups.includes(name));

  const run = async (method: "PUT" | "DELETE", body: object) => {
    setIsSaving(true);
    setActionError(null);
    try {
      await apiFetch(api, method, body);
      setData(await apiFetch<UserWithCount[]>("/api/users"));
      setEditing(null);
    } catch (e) {
      setActionError(toMessage(e));
    } finally {
      setIsSaving(false);
    }
  };

  const rename = async (name: string) => {
    const next = cleanGroupName(newName);
    if (!next || isSaving) return;
    if (next === name) {
      setEditing(null);
      return;
    }
    const isMerge = names.includes(next);
    if (
      isMerge &&
      !(await confirm(
        `「${next}」はすでにあります。「${name}」のメンバーを移して、1つにまとめますか？`,
        "まとめる",
      ))
    ) {
      return;
    }
    run("PUT", { name, newName: next });
  };

  const remove = async (name: string) => {
    const message = `所属「${name}」を削除しますか？\n${membersOf(name).length}人から、この所属が外れます。ユーザーと、書いた関係は残ります。`;
    if (await confirm(message)) run("DELETE", { name });
  };

  return (
    <main>
      <h1 className="mb-2 text-2xl font-bold">所属の管理</h1>
      <p className="mb-4 text-sm text-mute">
        新しい所属を作るときや、メンバーを変えるときは、
        <Link href="/users" className="underline">
          ユーザー
        </Link>
        の編集画面を使います。
      </p>
      <ErrorMessage message={error ?? actionError} />
      {!users && !error && <Loading />}
      {users && names.length === 0 && (
        <p className="text-mute">所属はまだありません。</p>
      )}
      <ul className="divide-y divide-line">
        {names.map((name) => (
          <li key={name} className="py-3">
            {editing === name ? (
              <form
                onSubmit={(e) => {
                  e.preventDefault();
                  rename(name);
                }}
                className="flex flex-wrap gap-2"
              >
                <input
                  type="text"
                  aria-label={`${name}の新しい名前`}
                  autoFocus
                  value={newName}
                  maxLength={userLimits.group}
                  onChange={(e) => setNewName(e.target.value)}
                  className={cn(textInput, "min-w-48 flex-1")}
                />
                <button
                  type="submit"
                  disabled={isSaving || !cleanGroupName(newName)}
                  className={primaryButton}
                >
                  {isSaving ? "保存中..." : "保存"}
                </button>
                <button
                  type="button"
                  onClick={() => setEditing(null)}
                  className={subButton}
                >
                  やめる
                </button>
              </form>
            ) : (
              <div className="flex items-center justify-between gap-3">
                <div className="min-w-0">
                  <Link
                    href={groupHref(name)}
                    className="font-bold break-words hover:underline"
                  >
                    {name}
                  </Link>
                  <p className="text-sm break-words text-mute">
                    {membersOf(name).length}人：
                    {membersOf(name)
                      .map((u) => u.name)
                      .join("、")}
                  </p>
                </div>
                <div className="flex shrink-0 gap-2">
                  <button
                    type="button"
                    disabled={isSaving}
                    onClick={() => {
                      setEditing(name);
                      setNewName(name);
                      setActionError(null);
                    }}
                    className={subButton}
                  >
                    名前を変更
                  </button>
                  <button
                    type="button"
                    disabled={isSaving}
                    onClick={() => remove(name)}
                    className={dangerButton}
                  >
                    削除
                  </button>
                </div>
              </div>
            )}
          </li>
        ))}
      </ul>
    </main>
  );
};

export default Page;
