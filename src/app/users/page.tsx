"use client";
import Link from "next/link";
import Avatar from "@/app/_components/Avatar";
import { useIsOwner } from "@/app/_components/SessionProvider";
import { ErrorMessage, Loading } from "@/app/_components/Status";
import { primaryButton } from "@/app/_components/styles";
import type { GuestProfile, UserWithCount } from "@/app/_types/User";
import { apiFetch } from "@/app/_utils/apiClient";
import { profileHref } from "@/lib/mentions";
import { useApi } from "@/app/_utils/useApi";

const Page: React.FC = () => {
  const { data: users, error } = useApi<UserWithCount[]>("/api/users", true);
  const { data: guests } = useApi<GuestProfile[]>("/api/guests", true);
  const { data: settings, setData: setSettings } = useApi<{
    autoPost: boolean;
  }>("/api/activity");

  const isOwner = useIsOwner();

  const changeAutoPost = async (autoPost: boolean) => {
    setSettings({ autoPost }); // 先に見た目を変え、失敗したら元に戻す
    try {
      await apiFetch("/api/activity", "PUT", { autoPost });
    } catch (e) {
      console.error(e);
      setSettings({ autoPost: !autoPost });
    }
  };

  return (
    <main>
      <div className="mb-3 flex items-center justify-between gap-3">
        <h1 className="text-2xl font-bold">ユーザー</h1>
        <Link href="/users/new" className={primaryButton}>
          ユーザーを増やす
        </Link>
      </div>

      {isOwner && settings && (
        <label className="mb-4 flex cursor-pointer items-center gap-2 text-sm">
          <input
            type="checkbox"
            checked={settings.autoPost}
            onChange={(e) => changeAutoPost(e.target.checked)}
            className="size-4 accent-accent"
          />
          自動で投稿する（サイトを開いている間、約3分に1回）
        </label>
      )}

      <ErrorMessage message={error} />
      {!users && !error && <Loading />}
      {users?.length === 0 && <p className="text-mute">ユーザーがいません。</p>}
      <ul className="grid gap-3 sm:grid-cols-2">
        {users?.map((user) => (
          <li key={user.id}>
            <Link
              href={`/users/${user.id}`}
              className="group flex h-full gap-3 rounded-2xl border border-line bg-panel p-4 transition hover:-translate-y-0.5 hover:border-mute"
            >
              <span className="transition group-hover:-rotate-12">
                <Avatar
                  icon={user.icon}
                  color={user.color}
                  image={user.image}
                />
              </span>
              <span className="min-w-0 flex-1">
                <span className="flex items-baseline justify-between gap-2">
                  <span className="truncate font-bold">{user.name}</span>
                  {!isOwner && user.canEdit && (
                    <span className="mr-auto rounded bg-line px-1.5 text-xs whitespace-nowrap text-mute">
                      自分が作った
                    </span>
                  )}
                  <span className="text-sm whitespace-nowrap text-mute">
                    投稿 {user.postCount}
                  </span>
                </span>
                <span className="mt-1 line-clamp-2 text-sm text-mute">
                  {user.bio || user.topic}
                </span>
              </span>
            </Link>
          </li>
        ))}
      </ul>

      {!!guests?.length && (
        <>
          <h2 className="mt-8 mb-3 text-lg font-bold">友達</h2>
          <ul className="grid gap-3 sm:grid-cols-2">
            {guests.map((guest) => (
              <li key={guest.id}>
                <Link
                  href={profileHref(guest.id)}
                  className="flex h-full items-center gap-3 rounded-2xl border border-line bg-panel p-4 transition hover:-translate-y-0.5 hover:border-mute"
                >
                  <Avatar
                    icon={guest.icon}
                    color={guest.color}
                    image={guest.image}
                  />
                  <span className="min-w-0">
                    <span className="block truncate font-bold">
                      {guest.name}
                    </span>
                    {guest.bio && (
                      <span className="line-clamp-2 text-sm text-mute">
                        {guest.bio}
                      </span>
                    )}
                  </span>
                </Link>
              </li>
            ))}
          </ul>
        </>
      )}
    </main>
  );
};

export default Page;
