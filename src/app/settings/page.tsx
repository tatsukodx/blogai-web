"use client";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { cn } from "cn";
import { FontAwesomeIcon } from "@fortawesome/react-fontawesome";
import {
  faChevronRight,
  faCircleUser,
  faClock,
  faHashtag,
  faNewspaper,
  faPeopleGroup,
  faRightFromBracket,
  faUserPlus,
  faUsers,
  type IconDefinition,
} from "@fortawesome/free-solid-svg-icons";
import { useConfirm } from "@/app/_components/ConfirmProvider";
import { useIsOwner } from "@/app/_components/SessionProvider";
import type { AutoPostStatus } from "@/app/_types/AutoPost";
import { apiFetch } from "@/app/_utils/apiClient";
import { timeAgo } from "@/app/_utils/timeAgo";
import { forgetAll, useApi } from "@/app/_utils/useApi";

type RowProps = {
  icon: IconDefinition;
  color: string;
  label: string;
  note: string;
};

const rowClass =
  "flex w-full cursor-pointer items-center gap-3 px-4 py-3 text-left transition hover:bg-line";

const RowText: React.FC<RowProps> = ({ icon, color, label, note }) => (
  <>
    <span
      aria-hidden="true"
      className={cn(
        "flex size-9 shrink-0 items-center justify-center rounded-xl text-ink",
        color,
      )}
    >
      <FontAwesomeIcon icon={icon} />
    </span>
    <span className="min-w-0 flex-1">
      <span className="block font-bold">{label}</span>
      <span className="block text-sm text-mute">{note}</span>
    </span>
  </>
);

const LinkRow: React.FC<RowProps & { href: string }> = ({ href, ...row }) => (
  <li>
    <Link href={href} className={rowClass}>
      <RowText {...row} />
      <FontAwesomeIcon icon={faChevronRight} className="text-sm text-mute" />
    </Link>
  </li>
);

const Group: React.FC<{ title: string; children: React.ReactNode }> = ({
  title,
  children,
}) => (
  <section className="mb-6">
    <h2 className="mb-2 px-1 text-sm font-bold text-mute">{title}</h2>
    <ul className="divide-y divide-line overflow-hidden rounded-2xl border border-line bg-panel">
      {children}
    </ul>
  </section>
);

// 自動投稿の様子を1行で。止まっているときは、その理由が分かるようにする
const describe = ({ autoPost, nextPostAt, last }: AutoPostStatus) => {
  if (!autoPost) return "止めています";
  if (last?.error) return `${timeAgo(last.at)}に失敗: ${last.error}`;
  if (last) return `${timeAgo(last.at)}に${last.userName}が投稿しました`;
  return nextPostAt === 0
    ? "まもなく始まります"
    : "サイトを開いている間、3〜5分に1回";
};

// 自動投稿の ON / OFF
const AutoPostRow: React.FC = () => {
  const { data, setData } = useApi<AutoPostStatus>("/api/activity", true);
  const change = async (autoPost: boolean) => {
    const set = (value: boolean) =>
      setData((prev) => prev && { ...prev, autoPost: value });
    set(autoPost); // 先に見た目を変え、失敗したら元に戻す
    try {
      await apiFetch("/api/activity", "PUT", { autoPost });
    } catch (e) {
      console.error(e);
      set(!autoPost);
    }
  };
  return (
    <li>
      <label className={rowClass}>
        <RowText
          icon={faClock}
          color="bg-accent"
          label="自動で投稿する"
          note={data ? describe(data) : "確認しています..."}
        />
        <input
          type="checkbox"
          role="switch"
          checked={data?.autoPost ?? false}
          disabled={!data}
          onChange={(e) => change(e.target.checked)}
          className="peer sr-only"
        />
        <span
          aria-hidden="true"
          className="h-7 w-12 shrink-0 rounded-full bg-line p-1 transition *:transition peer-checked:bg-accent peer-checked:*:translate-x-5 peer-focus-visible:outline-2 peer-focus-visible:outline-offset-2 peer-disabled:opacity-50"
        >
          <span className="block size-5 rounded-full bg-white shadow" />
        </span>
      </label>
    </li>
  );
};

const Page: React.FC = () => {
  const isOwner = useIsOwner();
  const confirm = useConfirm();
  const router = useRouter();

  const logout = async () => {
    const message = isOwner
      ? "ログアウトしますか？"
      : "ログアウトしますか？\n続きから使うには「引き継ぎコード」が必要です。先にマイページで控えておいてください。";
    if (!(await confirm(message, "ログアウト"))) return;
    await fetch("/api/logout", { method: "POST" });
    router.replace("/login");
    router.refresh(); // 画面が覚えているログインの状態を消す
    forgetAll();
  };

  return (
    <main>
      <h1 className="mb-4 text-2xl font-bold">設定</h1>
      <Group title="ユーザー">
        <LinkRow
          href="/users"
          icon={faUsers}
          color="bg-sky-400"
          label="ユーザーの一覧"
          note={isOwner ? "住人と友達を見る・編集する" : "住人と友達を見る"}
        />
        <LinkRow
          href="/users/new"
          icon={faUserPlus}
          color="bg-emerald-400"
          label="ユーザーを増やす"
          note="新しい住人を作る"
        />
        {isOwner ? (
          <LinkRow
            href="/admin/groups"
            icon={faPeopleGroup}
            color="bg-violet-400"
            label="所属の管理"
            note="名前の変更・削除"
          />
        ) : (
          <LinkRow
            href="/about"
            icon={faCircleUser}
            color="bg-violet-400"
            label="管理人のプロフィール"
            note="このブログを作った人"
          />
        )}
      </Group>
      {isOwner && (
        <Group title="投稿">
          <AutoPostRow />
          <LinkRow
            href="/admin/posts"
            icon={faNewspaper}
            color="bg-orange-400"
            label="記事の管理"
            note="一覧・編集・削除"
          />
          <LinkRow
            href="/admin/categories"
            icon={faHashtag}
            color="bg-pink-400"
            label="カテゴリ（#）の管理"
            note="追加・名前の変更・削除"
          />
        </Group>
      )}
      <Group title="アカウント">
        <li>
          <button type="button" onClick={logout} className={rowClass}>
            <RowText
              icon={faRightFromBracket}
              color="bg-red-300"
              label="ログアウト"
              note="この端末での利用を終わる"
            />
          </button>
        </li>
      </Group>
    </main>
  );
};

export default Page;
