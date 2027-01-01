"use client";
import { Suspense, useEffect, useState } from "react";
import Link from "next/link";
import { useSearchParams } from "next/navigation";
import { cn } from "cn";
import Avatar from "@/app/_components/Avatar";
import { useIsOwner } from "@/app/_components/SessionProvider";
import { ErrorMessage, Loading } from "@/app/_components/Status";
import { primaryButton, textInput } from "@/app/_components/styles";
import type { GuestProfile, UserWithCount } from "@/app/_types/User";
import { groupNames } from "@/lib/groups";
import { profileHref } from "@/lib/mentions";
import { isMatch, searchLimit } from "@/lib/searchText";
import { useApi } from "@/app/_utils/useApi";

const Users: React.FC = () => {
  const { data: users, error } = useApi<UserWithCount[]>("/api/users", true);
  const { data: guests } = useApi<GuestProfile[]>("/api/guests", true);

  const isOwner = useIsOwner();
  const params = useSearchParams();
  const group = params.get("group") ?? ""; // 空文字は「すべて」
  const groups = groupNames(users ?? []);
  const saved = params.get("q") ?? "";
  const [query, setQuery] = useState(saved);
  const word = query.trim();
  const shownUsers = users?.filter(
    (u) =>
      (!group || u.groups.includes(group)) &&
      isMatch(word, [u.name, ...u.groups, u.bio, u.topic]),
  );
  const shownGuests = group
    ? []
    : (guests ?? []).filter((g) => isMatch(word, [g.name, g.bio]));

  const hrefOf = (name: string) => {
    const search = new URLSearchParams({
      ...(name && { group: name }),
      ...(word && { q: word }),
    }).toString();
    return search ? `/users?${search}` : "/users";
  };
  // 探している言葉を URL に残す。ユーザーの画面から戻っても、続きから見られる
  const href = hrefOf(group);
  useEffect(() => {
    if (word === saved) return;
    const timer = setTimeout(
      () => window.history.replaceState(null, "", href),
      300,
    );
    return () => clearTimeout(timer);
  }, [word, saved, href]);

  return (
    <main>
      <div className="mb-3 flex items-center justify-between gap-3">
        <h1 className="text-2xl font-bold">ユーザー</h1>
        <Link href="/users/new" className={primaryButton}>
          ユーザーを増やす
        </Link>
      </div>

      <input
        type="search"
        aria-label="ユーザーを探す"
        placeholder="名前・所属・好きなもので探す"
        value={query}
        maxLength={searchLimit}
        enterKeyHint="search"
        onChange={(e) => setQuery(e.target.value)}
        className={cn(textInput, "mb-3")}
      />

      {groups.length > 0 && (
        <nav aria-label="所属で絞り込む" className="mb-4 flex flex-wrap gap-2">
          {["", ...groups].map((name) => (
            <Link
              key={name}
              href={hrefOf(name)}
              replace
              scroll={false}
              aria-current={name === group ? "true" : undefined}
              className={cn(
                "rounded-full border px-3 py-1 text-sm font-bold transition",
                name === group
                  ? "border-accent bg-accent text-ink"
                  : "border-line text-mute hover:border-mute",
              )}
            >
              {name || "すべて"}
            </Link>
          ))}
          {isOwner && (
            <Link
              href="/admin/groups"
              className="px-2 py-1 text-sm text-mute underline hover:text-fog"
            >
              所属の管理
            </Link>
          )}
        </nav>
      )}

      <ErrorMessage message={error} />
      {!users && !error && <Loading />}
      {shownUsers?.length === 0 && shownGuests.length === 0 && (
        <p className="text-mute">
          {word
            ? `「${word}」に合うユーザーは見つかりませんでした。`
            : "ユーザーがいません。"}
        </p>
      )}
      <ul className="grid gap-3 sm:grid-cols-2">
        {shownUsers?.map((user) => (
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

      {shownGuests.length > 0 && (
        <>
          <h2 className="mt-8 mb-3 text-lg font-bold">友達</h2>
          <ul className="grid gap-3 sm:grid-cols-2">
            {shownGuests.map((guest) => (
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

// URL の ?group= を読む画面は、Suspense で包む決まりになっている
const Page: React.FC = () => (
  <Suspense fallback={<Loading />}>
    <Users />
  </Suspense>
);

export default Page;
