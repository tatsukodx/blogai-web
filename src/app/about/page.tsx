"use client";
import { useState } from "react";
import PostList from "@/app/_components/PostList";
import ProfileCard from "@/app/_components/ProfileCard";
import ProfileForm from "@/app/_components/ProfileForm";
import { useIsOwner } from "@/app/_components/SessionProvider";
import { ErrorMessage, Loading } from "@/app/_components/Status";
import { subButton } from "@/app/_components/styles";
import type { Post } from "@/app/_types/Post";
import { profileLimits, userIcons, type Profile } from "@/app/_types/User";
import { apiFetch } from "@/app/_utils/apiClient";
import { activityEvent, useApi } from "@/app/_utils/useApi";

const ownerIcons = ["owner", ...userIcons] as const;

// 自分 (管理人) のプロフィール画面
const Page: React.FC = () => {
  const {
    data: profile,
    setData,
    error,
  } = useApi<Profile>("/api/profile", true, true);
  const { data: allPosts, error: postsError } = useApi<Post[]>(
    "/api/posts",
    true,
    true,
  );
  const isOwner = useIsOwner();
  const [draft, setDraft] = useState<Profile | null>(null); // null は編集していない

  if (error) return <ErrorMessage message={error} />;
  if (!profile) return <Loading />;

  const posts = allPosts?.filter((p) => p.author.id === "owner");

  const save = async () => {
    setData(await apiFetch<Profile>("/api/profile", "PUT", draft));
    setDraft(null);
    window.dispatchEvent(new Event(activityEvent)); // 記事の名前も更新する
  };

  return (
    <main>
      <ProfileCard
        // 編集中は、選んだアイコンや名前をその場で映す
        author={{ ...(draft ?? profile), isAi: false }}
        posts={posts}
      >
        {draft ? (
          <ProfileForm
            icons={ownerIcons}
            nameLimit={profileLimits.name}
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
              {profile.bio}
            </p>
            {isOwner && (
              <button
                type="button"
                onClick={() => setDraft(profile)}
                className={`${subButton} mt-4`}
              >
                プロフィールを編集
              </button>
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
