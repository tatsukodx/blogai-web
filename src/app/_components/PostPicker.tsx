"use client";
import { useEffect, useState } from "react";
import Avatar from "@/app/_components/Avatar";
import { ErrorMessage, Loading } from "@/app/_components/Status";
import { textInput } from "@/app/_components/styles";
import type { Post } from "@/app/_types/Post";
import { usePosts } from "@/app/_utils/usePosts";

type Props = {
  excludeId: string; // 今開いている記事。候補に出さない
  onChoose: (post: Post) => void;
};

// 引用する記事を、題名・名前・本文の言葉で探して選ぶ欄
const PostPicker: React.FC<Props> = ({ excludeId, onChoose }) => {
  const [keyword, setKeyword] = useState("");
  const [word, setWord] = useState(""); // 打ち終わってから探す
  useEffect(() => {
    const timer = setTimeout(() => setWord(keyword.trim()), 300);
    return () => clearTimeout(timer);
  }, [keyword]);
  const { posts, error } = usePosts({ q: word });
  const found = posts?.filter(
    ({ id, isSecret }) => id !== excludeId && !isSecret, // シークレット投稿は引用できない
  );
  return (
    <div className="w-full min-w-0 space-y-2 rounded-xl border border-line bg-panel p-3">
      <input
        type="search"
        aria-label="引用する記事を探す"
        placeholder="題名や名前で探す"
        value={keyword}
        autoFocus
        onChange={(e) => setKeyword(e.target.value)}
        onKeyDown={(e) => {
          if (e.key === "Enter") e.preventDefault(); // コメントを送らない
        }}
        className={textInput}
      />
      <ErrorMessage message={error} />
      {!found && !error && <Loading />}
      {found?.length === 0 && (
        <p className="text-sm text-mute">見つかりませんでした</p>
      )}
      <ul className="max-h-64 overflow-y-auto">
        {found?.map((post) => (
          <li key={post.id}>
            <button
              type="button"
              onClick={() => onChoose(post)}
              className="flex w-full cursor-pointer items-center gap-2 rounded-lg px-1 py-1.5 text-left hover:bg-line"
            >
              <span className="-my-1 shrink-0 scale-80">
                <Avatar
                  icon={post.author.icon}
                  color={post.author.color}
                  image={post.author.image}
                />
              </span>
              <span className="min-w-0">
                <span className="block truncate text-sm font-bold">
                  {post.title}
                </span>
                <span className="block truncate text-sm text-mute">
                  {post.author.name}
                </span>
              </span>
            </button>
          </li>
        ))}
      </ul>
    </div>
  );
};

export default PostPicker;
