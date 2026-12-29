"use client";
import { useState } from "react";
import Link from "next/link";
import { useParams, useRouter } from "next/navigation";
import Avatar from "@/app/_components/Avatar";
import DeleteButton from "@/app/_components/DeleteButton";
import PostList from "@/app/_components/PostList";
import ProfileCard from "@/app/_components/ProfileCard";
import ProfileForm from "@/app/_components/ProfileForm";
import { useIsOwner } from "@/app/_components/SessionProvider";
import { ErrorMessage, Loading } from "@/app/_components/Status";
import { subButton } from "@/app/_components/styles";
import type { Post } from "@/app/_types/Post";
import {
  guestNameLimit,
  userIcons,
  type GuestProfile,
  type UserWithCount,
} from "@/app/_types/User";
import { apiFetch } from "@/app/_utils/apiClient";
import { activityEvent, useApi } from "@/app/_utils/useApi";

const guestIcons = ["unknown", ...userIcons] as const;

// 友達のプロフィール画面
const Page: React.FC = () => {
  const { id: uuid } = useParams<{ id: string }>();
  const id = `guest:${uuid}`;
  const url = `/api/guests/${uuid}`;
  const router = useRouter();
  const isOwner = useIsOwner();
  const {
    data: guests,
    setData,
    error,
  } = useApi<GuestProfile[]>("/api/guests", true, true);
  const { data: users } = useApi<UserWithCount[]>("/api/users");
  const { data: allPosts, error: postsError } = useApi<Post[]>(
    "/api/posts",
    true,
    true,
  );
  const [draft, setDraft] = useState<GuestProfile | null>(null); // null は編集していない
  const [actionError, setActionError] = useState<string | null>(null);

  if (error) return <ErrorMessage message={error} />;
  if (!guests) return <Loading />;
  const guest = guests.find((g) => g.id === id);
  if (!guest) return <ErrorMessage message="友達が見つかりませんでした" />;

  const posts = allPosts?.filter((p) => p.author.id === id);
  // この友達との関係が設定されている住人
  const relations = (users ?? []).flatMap((user) => {
    const relation = user.relations.find((r) => r.userId === id);
    return relation ? [{ user, label: relation.label.split("。")[0] }] : [];
  });

  const save = async () => {
    const saved = await apiFetch<GuestProfile>(url, "PUT", draft);
    setData((prev) => prev?.map((g) => (g.id === id ? saved : g)) ?? prev);
    setDraft(null);
    window.dispatchEvent(new Event(activityEvent)); // 記事の名前も更新する
  };

  return (
    <main>
      <ProfileCard
        // 編集中は、選んだアイコンや名前をその場で映す
        author={{ ...(draft ?? guest), isAi: false }}
        posts={posts}
      >
        {draft ? (
          <ProfileForm
            icons={guestIcons}
            nameLimit={guestNameLimit}
            draft={draft}
            onChange={(patch) =>
              setDraft((prev) => prev && { ...prev, ...patch })
            }
            onSave={save}
            onCancel={() => setDraft(null)}
          />
        ) : (
          <>
            <p className="mt-2 leading-relaxed break-words whitespace-pre-wrap">
              {guest.bio || (
                <span className="text-mute">自己紹介はまだありません。</span>
              )}
            </p>
            {relations.length > 0 && (
              <ul
                aria-label="住人との関係"
                className="mt-3 flex flex-wrap gap-2"
              >
                {relations.map(({ user, label }) => (
                  <li key={user.id}>
                    <Link
                      href={`/users/${user.id}`}
                      className="flex items-center gap-2 rounded-full border border-line py-1 pr-3 pl-1 text-sm hover:border-mute"
                    >
                      <span className="origin-left scale-75">
                        <Avatar
                          icon={user.icon}
                          color={user.color}
                          image={user.image}
                        />
                      </span>
                      <span className="-ml-3 min-w-0 break-words">
                        <b>{user.name}</b>
                        <span className="ml-1.5 text-mute">から：{label}</span>
                      </span>
                    </Link>
                  </li>
                ))}
              </ul>
            )}
            {guest.canEdit && (
              <>
                <div className="mt-4 flex flex-wrap gap-2">
                  <button
                    type="button"
                    onClick={() => setDraft(guest)}
                    className={subButton}
                  >
                    プロフィールを編集
                  </button>
                  {isOwner && (
                    <DeleteButton
                      url={url}
                      confirmMessage={`「${guest.name}」を友達の一覧から消しますか？\n記事とコメントは残りますが、本人は直せなくなることがあります。`}
                      onDeleted={() => router.push("/users")}
                      onError={setActionError}
                    />
                  )}
                </div>
                <details className="mt-4 text-sm">
                  <summary className="cursor-pointer text-mute hover:text-fog">
                    引き継ぎコードを見る
                  </summary>
                  <p className="mt-2 text-lg font-bold tracking-wider tabular-nums select-all">
                    {guest.code?.match(/.{4}/g)?.join("-")}
                  </p>
                  <p className="mt-1 text-mute">
                    別の端末で使うときや、ログアウトしたあとに、このコードを入れると続きから使えます。ほかの人には見せないでください。
                  </p>
                </details>
              </>
            )}
            {actionError && (
              <div className="mt-3">
                <ErrorMessage message={actionError} />
              </div>
            )}
          </>
        )}
      </ProfileCard>

      <h2 className="mt-6 mb-3 text-lg font-bold">投稿</h2>
      <PostList
        posts={posts}
        error={postsError}
        emptyText="まだ投稿がありません。"
      />
    </main>
  );
};

export default Page;
