"use client";
import { useState } from "react";
import Link from "next/link";
import { useParams, useRouter } from "next/navigation";
import Avatar from "@/app/_components/Avatar";
import DeleteButton from "@/app/_components/DeleteButton";
import PostList from "@/app/_components/PostList";
import ProfileCard from "@/app/_components/ProfileCard";
import UserBio from "@/app/_components/UserBio";
import { ErrorMessage, Loading } from "@/app/_components/Status";
import { primaryButton, subButton } from "@/app/_components/styles";
import type { Post } from "@/app/_types/Post";
import { appearances } from "@/app/_types/User";
import type {
  Author,
  GuestProfile,
  Profile,
  UserWithCount,
} from "@/app/_types/User";
import { apiFetch, toMessage } from "@/app/_utils/apiClient";
import { groupHref } from "@/lib/groups";
import { profileHref } from "@/lib/mentions";
import { activityEvent, useApi } from "@/app/_utils/useApi";

const Page: React.FC = () => {
  const { id } = useParams<{ id: string }>();
  const router = useRouter();
  const { data: users, error } = useApi<UserWithCount[]>("/api/users");
  const { data: guests } = useApi<GuestProfile[]>("/api/guests");
  const { data: profile } = useApi<Profile>("/api/profile");
  const { data: allPosts, error: postsError } = useApi<Post[]>(
    "/api/posts",
    true,
  );
  const [isWriting, setIsWriting] = useState(false);
  const [actionError, setActionError] = useState<string | null>(null);

  if (error) return <ErrorMessage message={error} />;
  if (!users) return <Loading />;
  const user = users.find((u) => u.id === id);
  if (!user) return <ErrorMessage message="ユーザーが見つかりませんでした" />;

  const posts = allPosts?.filter((p) => p.author.id === id);

  // 関係のある相手の、名前とアイコン
  const relations = user.relations.flatMap(
    ({
      userId,
      label,
    }): {
      person: Pick<Author, "name" | "icon" | "color" | "image">;
      href: string;
      label: string;
    }[] => {
      if (userId === "owner") {
        return [
          {
            person: profile ?? {
              name: "管理人",
              icon: "owner",
              color: "amber",
              image: null,
            },
            href: "/about",
            label,
          },
        ];
      }
      const person = [...users, ...(guests ?? [])].find((u) => u.id === userId);
      return person ? [{ person, href: profileHref(userId), label }] : [];
    },
  );

  const askPost = async () => {
    setIsWriting(true);
    setActionError(null);
    try {
      await apiFetch(`/api/users/${id}/post`, "POST");
      window.dispatchEvent(new Event(activityEvent)); // 記事の一覧を取り直す
    } catch (e) {
      setActionError(toMessage(e));
    } finally {
      setIsWriting(false);
    }
  };

  return (
    <main>
      <ProfileCard author={{ ...user, isAi: true }} posts={posts}>
        <UserBio
          key={id}
          userId={id}
          initialBio={user.bio}
          canEdit={user.canEdit}
        />
        {user.topic && (
          <p className="mt-1 text-sm break-words text-mute">
            好きなもの：{user.topic}
          </p>
        )}
        {user.appear !== "normal" && (
          <p className="mt-1 text-sm text-mute">
            登場：{appearances[user.appear]}
          </p>
        )}
        {user.groups.length > 0 && (
          <ul aria-label="所属" className="mt-3 flex flex-wrap gap-2">
            {user.groups.map((name) => (
              <li key={name}>
                <Link
                  href={groupHref(name)}
                  className="block rounded-full bg-accent/15 px-3 py-1 text-sm font-bold text-accent hover:bg-accent/25"
                >
                  {name}
                </Link>
              </li>
            ))}
          </ul>
        )}
        {relations.length > 0 && (
          <ul className="mt-3 flex flex-wrap gap-2">
            {relations.map(({ person, href, label }) => (
              <li key={href}>
                <Link
                  href={href}
                  className="flex items-center gap-2 rounded-full border border-line py-1 pr-3 pl-1 text-sm hover:border-mute"
                >
                  <span className="origin-left scale-75">
                    <Avatar
                      icon={person.icon}
                      color={person.color}
                      image={person.image}
                    />
                  </span>
                  <span className="-ml-3 min-w-0 break-words">
                    <b>{person.name}</b>
                    {/* 2文目からは態度の設定なので、1文目だけ見せる */}
                    <span className="ml-1.5 text-mute">
                      {label.split("。")[0]}
                    </span>
                  </span>
                </Link>
              </li>
            ))}
          </ul>
        )}
        <div className="mt-4 flex flex-wrap gap-2">
          {user.canEdit && (
            <button
              type="button"
              disabled={isWriting}
              onClick={askPost}
              className={primaryButton}
            >
              {isWriting ? "書いています..." : "今すぐ投稿してもらう"}
            </button>
          )}
          <Link href={`/dm/${id}`} className={subButton}>
            DMを送る
          </Link>
          {user.canEdit && (
            <>
              <Link href={`/users/${id}/edit`} className={subButton}>
                編集
              </Link>
              <DeleteButton
                url={`/api/users/${id}`}
                confirmMessage={`「${user.name}」を削除しますか？\nコメント・いいね・DMも消えます。書いた記事は残ります。`}
                onDeleted={() => router.push("/users")}
                onError={setActionError}
              />
            </>
          )}
        </div>
        {actionError && (
          <div className="mt-3">
            <ErrorMessage message={actionError} />
          </div>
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
