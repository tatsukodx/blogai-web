"use client";
import type { PostStats } from "@/app/_types/Post";
import { useApi } from "@/app/_utils/useApi";

// プロフィールの右上に出す、記事の数ともらったリアクションの数
const ProfileStats: React.FC<{ authorId: string }> = ({ authorId }) => {
  const { data } = useApi<PostStats>(
    `/api/posts/stats?author=${encodeURIComponent(authorId)}`,
    true,
    true,
  );
  const items = [
    { label: "投稿", value: data?.postCount },
    { label: "リアクション", value: data?.reactionCount },
  ];
  return (
    <dl className="flex gap-6 pt-3 text-center">
      {items.map(({ label, value }) => (
        <div key={label} className="flex flex-col-reverse">
          <dt className="text-xs whitespace-nowrap text-mute">{label}</dt>
          <dd className="text-xl font-bold tabular-nums">{value ?? "-"}</dd>
        </div>
      ))}
    </dl>
  );
};

export default ProfileStats;
