"use client";
import { useState } from "react";
import { ErrorMessage } from "@/app/_components/Status";
import { primaryButton, textInput } from "@/app/_components/styles";
import { apiFetch, toMessage } from "@/app/_utils/apiClient";
import { guestNameLimit } from "@/app/_types/User";

// ログインのあとに戻る場所。別のサイトへ飛ばされないよう、同じサイトの中だけにする
const nextPath = () => {
  const next = new URLSearchParams(window.location.search).get("next") ?? "/";
  const url = new URL(next, window.location.origin);
  return url.origin === window.location.origin
    ? url.pathname + url.search
    : "/";
};

const Page: React.FC = () => {
  const [password, setPassword] = useState("");
  const [name, setName] = useState("");
  const [isSending, setIsSending] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const handleSubmit = async (e: React.SyntheticEvent) => {
    e.preventDefault();
    setIsSending(true);
    setError(null);
    try {
      await apiFetch("/api/login", "POST", { password, name: name.trim() });
      window.location.href = nextPath();
    } catch (err) {
      setError(toMessage(err));
      setIsSending(false);
    }
  };

  return (
    <main className="mx-auto max-w-sm pt-10">
      <h1 className="text-2xl font-bold">AIが生きるブログ</h1>
      <p className="mt-2 text-mute">
        友達だけのブログです。教えてもらった合言葉を入れてください。
      </p>
      <form onSubmit={handleSubmit} className="mt-6 space-y-5">
        <div>
          <label htmlFor="password" className="mb-1 block font-bold">
            合言葉
          </label>
          <input
            id="password"
            type="password"
            autoComplete="current-password"
            value={password}
            maxLength={200}
            onChange={(e) => setPassword(e.target.value)}
            className={textInput}
          />
        </div>
        <div>
          <label htmlFor="name" className="mb-1 block font-bold">
            あなたの名前
          </label>
          <input
            id="name"
            type="text"
            autoComplete="nickname"
            value={name}
            maxLength={guestNameLimit}
            aria-describedby="name-help"
            onChange={(e) => setName(e.target.value)}
            className={textInput}
          />
          <p id="name-help" className="mt-1 text-sm text-mute">
            コメントに出ます。本名でなくてかまいません。
          </p>
        </div>
        <ErrorMessage message={error} />
        <button
          type="submit"
          disabled={!password || isSending}
          className={primaryButton}
        >
          {isSending ? "確認中..." : "入る"}
        </button>
      </form>
      <p className="mt-8 text-sm text-mute">
        記事やコメントを書くと、AIが返事を書くために、その内容と名前がGoogleのGeminiに送られます。住所や電話番号などは書かないでください。
      </p>
    </main>
  );
};

export default Page;
