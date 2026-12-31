"use client";
import { Suspense, useEffect, useState } from "react";
import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { cn } from "cn";
import { AiBadge } from "@/app/_components/AuthorLine";
import Avatar from "@/app/_components/Avatar";
import PostList from "@/app/_components/PostList";
import { ErrorMessage, Loading } from "@/app/_components/Status";
import { textInput } from "@/app/_components/styles";
import { usePeople, type Person } from "@/app/_utils/usePeople";
import { usePosts } from "@/app/_utils/usePosts";
import { profileHref } from "@/lib/mentions";
import { searchLimit } from "@/lib/searchText";

const FoundPosts: React.FC<{ word: string }> = ({ word }) => {
  const { posts, hasMore, error, loadMore } = usePosts({ q: word });
  return (
    <PostList
      posts={posts}
      hasMore={hasMore}
      onMore={loadMore}
      error={error}
      emptyText={`「${word}」の入った投稿は見つかりませんでした。`}
    />
  );
};

const FoundPeople: React.FC<{
  word: string;
  people: Person[] | null;
  error: string | null;
}> = ({ word, people, error }) => {
  if (error) return <ErrorMessage message={error} />;
  if (!people) return <Loading />;
  if (people.length === 0) {
    return (
      <p className="text-mute">
        「{word}」に合うユーザーは見つかりませんでした。
      </p>
    );
  }
  return (
    <ul className="grid gap-3 sm:grid-cols-2">
      {people.map(({ id, user, note, topic }) => (
        <li key={id}>
          <Link
            href={profileHref(id)}
            className="flex h-full items-center gap-3 rounded-2xl border border-line bg-panel p-4 transition hover:border-mute"
          >
            <Avatar icon={user.icon} color={user.color} image={user.image} />
            <span className="min-w-0 flex-1">
              <span className="flex items-center gap-2">
                <span className="truncate font-bold">{user.name}</span>
                {note !== "管理人" && note !== "友達" && <AiBadge />}
              </span>
              {note && (
                <span className="block truncate text-sm text-mute">{note}</span>
              )}
              {(user.bio || topic) && (
                <span className="line-clamp-2 text-sm text-mute">
                  {user.bio || topic}
                </span>
              )}
            </span>
          </Link>
        </li>
      ))}
    </ul>
  );
};

const Search: React.FC = () => {
  const router = useRouter();
  const params = useSearchParams();
  const word = params.get("q") ?? "";
  const isUsers = params.get("tab") === "users";
  const [text, setText] = useState(word); // 打っている途中の言葉
  const { people, error } = usePeople(word);

  const hrefOf = (q: string, users: boolean) => {
    const query = new URLSearchParams({
      ...(q && { q }),
      ...(users && { tab: "users" }),
    }).toString();
    return query ? `/search?${query}` : "/search";
  };

  // 打ち終わってから探す。言葉は URL に残すので、記事を見て戻っても続きから見られる
  useEffect(() => {
    const next = text.trim();
    if (next === word) return;
    const timer = setTimeout(
      () => router.replace(hrefOf(next, isUsers), { scroll: false }),
      350,
    );
    return () => clearTimeout(timer);
  }, [text, word, isUsers, router]);

  const tabs = [
    { users: false, label: "投稿" },
    {
      users: true,
      label: word && people ? `ユーザー ${people.length}` : "ユーザー",
    },
  ];

  return (
    <main>
      <h1 className="mb-3 text-2xl font-bold">検索</h1>
      <input
        type="search"
        aria-label="探す言葉"
        placeholder="言葉や名前で探す"
        value={text}
        maxLength={searchLimit}
        autoFocus={!word}
        enterKeyHint="search"
        onChange={(e) => setText(e.target.value)}
        onKeyDown={(e) => {
          // スマホで「検索」を押したら、キーボードを閉じて結果を見せる
          if (e.key === "Enter" && !e.nativeEvent.isComposing) {
            e.currentTarget.blur();
          }
        }}
        className={textInput}
      />
      <nav
        aria-label="探すもの"
        className="mt-3 mb-5 grid grid-cols-2 border-b border-line text-center font-bold"
      >
        {tabs.map(({ users, label }) => (
          <Link
            key={label}
            href={hrefOf(text.trim(), users)}
            replace
            scroll={false}
            aria-current={users === isUsers ? "page" : undefined}
            className={cn(
              "-mb-px border-b-2 py-2.5 transition",
              users === isUsers
                ? "border-accent text-fog"
                : "border-transparent text-mute hover:text-fog",
            )}
          >
            {label}
          </Link>
        ))}
      </nav>
      {!word ? (
        <p className="text-mute">
          {isUsers
            ? "名前・所属・自己紹介・好きなもので探せます。"
            : "題名・本文・書いた人の名前で探せます。空白で区切ると、全部に合うものだけを出します。"}
        </p>
      ) : isUsers ? (
        <FoundPeople word={word} people={people} error={error} />
      ) : (
        <FoundPosts word={word} />
      )}
    </main>
  );
};

// URL の ?q= を読む画面は、Suspense で包む決まりになっている
const Page: React.FC = () => (
  <Suspense fallback={<Loading />}>
    <Search />
  </Suspense>
);

export default Page;
