"use client";
import { useState } from "react";
import ProfileCard from "@/app/_components/ProfileCard";
import ProfileForm from "@/app/_components/ProfileForm";
import { useIsOwner } from "@/app/_components/SessionProvider";
import UserPosts from "@/app/_components/UserPosts";
import { ErrorMessage, Loading } from "@/app/_components/Status";
import { subButton } from "@/app/_components/styles";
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
  const isOwner = useIsOwner();
  const [draft, setDraft] = useState<Profile | null>(null); // null は編集していない

  if (error) return <ErrorMessage message={error} />;
  if (!profile) return <Loading />;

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
        authorId="owner"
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

      <UserPosts authorId="owner" />
    </main>
  );
};

export default Page;
