"use client";
import { useEffect, useState } from "react";
import Image from "next/image";
import Link from "next/link";
import { cn } from "cn";
import { FontAwesomeIcon } from "@fortawesome/react-fontawesome";
import { faSpinner } from "@fortawesome/free-solid-svg-icons";
import { talkQuoteLimit, type Comment } from "@/app/_types/User";
import AuthorLine from "@/app/_components/AuthorLine";
import { useConfirm } from "@/app/_components/ConfirmProvider";
import CommentForm, { type CommentDraft } from "@/app/_components/CommentForm";
import CommentQuote from "@/app/_components/CommentQuote";
import MentionText from "@/app/_components/MentionText";
import ReactionBar from "@/app/_components/ReactionBar";
import ReplyTargets from "@/app/_components/ReplyTargets";
import { useIsOwner, useSession } from "@/app/_components/SessionProvider";
import StickerImage from "@/app/_components/StickerImage";
import { ErrorMessage } from "@/app/_components/Status";
import { primaryButton, subButton } from "@/app/_components/styles";
import { apiFetch, toMessage } from "@/app/_utils/apiClient";
import { quoteQuery, talkQuery } from "@/app/_utils/quoteQuery";
import { activityEvent } from "@/app/_utils/useApi";

// 開発モードでは useEffect が2回動くため、最初の依頼は使い回して1回にする
const firstRequests = new Map<string, Promise<Comment[]>>();

// AIに頼めるのは管理人だけなので、友達は読むだけにする
// 自分の記事なら、投稿した直後に裏で書かれているコメントが届くまで少し待つ
const loadOrAsk = async (
  url: string,
  isOwner: boolean,
  isMine: boolean,
): Promise<Comment[]> => {
  const hasAi = (list: Comment[]) => list.some((c) => c.author.isAi);
  let saved = await apiFetch<Comment[]>(url);
  if (isOwner) {
    return hasAi(saved) ? saved : apiFetch<Comment[]>(url, "POST");
  }
  for (let i = 0; isMine && !hasAi(saved) && i < maxChecks; i++) {
    await new Promise((resolve) => setTimeout(resolve, checkInterval));
    saved = await apiFetch<Comment[]>(url);
  }
  return saved;
};
const checkInterval = 4000; // 4秒ごとに
const maxChecks = 10; // 10回まで見に行く

// 返信をさかのぼった、いちばん上のコメント
const rootOf = (comments: Comment[], comment: Comment): Comment => {
  const parent = comments.find((c) => c.id === comment.replyTo?.id);
  return parent ? rootOf(comments, parent) : comment;
};

// 新しいコメントを上にし、返信は元のコメントのすぐ下に (古い順で) 並べる
const toThreads = (comments: Comment[]): Comment[] =>
  comments
    .filter((c) => !c.replyTo)
    .reverse()
    .flatMap((root) =>
      comments.filter((c) => rootOf(comments, c).id === root.id),
    );

// 一緒に返信できる人たち。同じ会話にいる、ほかの人の最新のコメント
const othersInTalk = (
  comments: Comment[],
  comment: Comment,
  myId: string,
): Comment[] => {
  const rootId = rootOf(comments, comment).id;
  const latest = new Map<string, Comment>();
  for (const c of comments) {
    const isOther = c.author.id !== myId && c.author.id !== comment.author.id;
    if (isOther && rootOf(comments, c).id === rootId)
      latest.set(c.author.id, c);
  }
  return [...latest.values()];
};

const smallButton =
  "cursor-pointer rounded-full px-2.5 py-1 text-sm text-mute hover:bg-line hover:text-fog";

type Props = {
  postId: string;
  isMine: boolean;
  isSecret: boolean; // シークレット投稿なら、引用のボタンを出さない
};

// 記事のコメント欄。まだAIのコメントが無ければ、自動で書き込みに来る
const Comments: React.FC<Props> = ({ postId, isMine, isSecret }) => {
  const url = `/api/posts/${postId}/ai-comment`;
  const myUrl = `/api/posts/${postId}/comments`; // 自分のコメント用
  const isOwner = useIsOwner();
  const [comments, setComments] = useState<Comment[]>([]);
  const [isWriting, setIsWriting] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [targetId, setTargetId] = useState<string | null>(null); // 通知で知らされたコメント
  const confirm = useConfirm();
  const [picked, setPicked] = useState<string[] | null>(null); // 引用する会話を選んでいる間、選んだコメント
  const [updateCount, setUpdateCount] = useState(0); // 増えたら、少し待って何回か取り直す
  const session = useSession();
  const myId = isOwner ? "owner" : `guest:${session?.id}`; // 自分のコメントの author.id
  const [alsoIds, setAlsoIds] = useState<string[]>([]); // 一緒に返信する人のコメント
  const [replyingTo, setReplyingTo] = useState<string | null>(null); // 返信を書いている相手のコメント
  const [waitingCount, setWaitingCount] = useState(0); // 自分のコメントへの返事待ちの数
  const [failed, setFailed] = useState<{ id: string; message: string } | null>(
    null,
  ); // 返事をもらえなかった自分のコメント

  useEffect(() => {
    let ignore = false;
    const start = async () => {
      const request = firstRequests.get(url) ?? loadOrAsk(url, isOwner, isMine);
      firstRequests.set(url, request);
      try {
        const result = await request;
        if (!ignore) {
          setComments(result);
          setUpdateCount((n) => n + 1);
        }
      } catch (e) {
        if (!ignore) setError(toMessage(e));
      } finally {
        firstRequests.delete(url);
        if (!ignore) setIsWriting(false);
      }
    };
    start();
    return () => {
      ignore = true;
    };
  }, [url, isOwner, isMine]);

  // ほかの人のコメントや言い合いの続きを、開いたままでも出す
  useEffect(() => {
    let ignore = false;
    const reload = async () => {
      try {
        const latest = await apiFetch<Comment[]>(url);
        if (!ignore && latest.length > 0) setComments(latest);
      } catch (e) {
        console.warn(e);
      }
    };
    const timers =
      updateCount > 0
        ? [6, 12, 20, 35].map((s) => setTimeout(reload, s * 1000))
        : [];
    window.addEventListener(activityEvent, reload);
    return () => {
      ignore = true;
      timers.forEach(clearTimeout);
      window.removeEventListener(activityEvent, reload);
    };
  }, [url, updateCount]);

  // 通知から来たときは、そのコメントまで動かして、しばらく枠を付ける
  const isLoaded = comments.length > 0;
  useEffect(() => {
    if (!isLoaded) return;
    // 一度開いたページへ戻ると、# の部分が2つ重なることがあるので、1つ目だけを見る
    const id = /#comment-([^#]+)/.exec(window.location.hash)?.[1];
    const element = id && document.getElementById(`comment-${id}`);
    if (!element) return;
    element.scrollIntoView({ block: "center" });
    const start = setTimeout(() => setTargetId(id), 0);
    const end = setTimeout(() => setTargetId(null), 3000);
    return () => {
      clearTimeout(start);
      clearTimeout(end);
    };
  }, [isLoaded]);

  const askMore = async () => {
    setIsWriting(true);
    setError(null);
    try {
      setComments(await apiFetch<Comment[]>(url, "POST"));
      setUpdateCount((n) => n + 1);
    } catch (e) {
      setError(toMessage(e));
    } finally {
      setIsWriting(false);
    }
  };

  // 自分のコメントに返事をもらう。待っている間も、画面はそのまま使える
  const askReply = async (commentId: string) => {
    setFailed(null);
    setWaitingCount((n) => n + 1);
    try {
      setComments(
        await apiFetch<Comment[]>(`${myUrl}/${commentId}/reply`, "POST"),
      );
      setUpdateCount((n) => n + 1);
    } catch (e) {
      setFailed({ id: commentId, message: toMessage(e) });
    } finally {
      setWaitingCount((n) => n - 1);
    }
  };

  const send = async (draft: CommentDraft, targets: string[] = []) => {
    const [replyTo, ...alsoTo] = targets;
    const saved = await apiFetch<{ id: string; comments: Comment[] }>(
      myUrl,
      "POST",
      { ...draft, replyTo, alsoTo },
    );
    setComments(saved.comments);
    setReplyingTo(null);
    askReply(saved.id);
  };

  const remove = async (commentId: string) => {
    if (!(await confirm("このコメントを消しますか？"))) return;
    setError(null);
    try {
      setComments(await apiFetch<Comment[]>(`${myUrl}/${commentId}`, "DELETE"));
      if (failed?.id === commentId) setFailed(null);
    } catch (e) {
      setError(toMessage(e));
    }
  };

  const replyForm = (comment: Comment) => {
    const others = othersInTalk(comments, comment, myId);
    const isMe = comment.author.id === myId;
    // 自分のコメントから返信するときは、選んだ人だけに返す
    const targets =
      isMe && alsoIds.length > 0 ? alsoIds : [comment.id, ...alsoIds];
    return (
      <CommentForm
        postId={postId}
        label={isMe ? "続きを書く" : `${comment.author.name}に返信`}
        autoFocus
        onSubmit={(draft) => send(draft, targets)}
        onCancel={() => setReplyingTo(null)}
      >
        {others.length > 0 && (
          <ReplyTargets
            main={isMe ? undefined : comment}
            others={others}
            chosenIds={alsoIds}
            onChange={setAlsoIds}
          />
        )}
      </CommentForm>
    );
  };

  const threads = toThreads(comments);
  // 見えている順に並べる。選んだあとで消されたコメントは外す
  const chosen = threads.filter((c) => picked?.includes(c.id));
  const togglePick = (commentId: string) =>
    setPicked((prev) =>
      !prev || prev.includes(commentId)
        ? (prev?.filter((id) => id !== commentId) ?? null)
        : [...prev, commentId].slice(0, talkQuoteLimit),
    );
  const threadIds = (root: Comment) =>
    threads
      .filter((c) => rootOf(comments, c).id === root.id)
      .map((c) => c.id)
      .slice(0, talkQuoteLimit);

  return (
    <section id="comments" className="mt-8">
      <div className="flex items-center justify-between gap-3">
        <h2 className="text-lg font-bold">コメント {comments.length}件</h2>
        {!isSecret && comments.length > 1 && (
          <button
            type="button"
            aria-pressed={picked !== null}
            onClick={() => {
              setPicked(picked ? null : []);
              setReplyingTo(null);
            }}
            className={cn(
              smallButton,
              picked && "bg-accent/15 font-bold text-accent",
            )}
          >
            会話を引用
          </button>
        )}
      </div>
      <CommentForm
        postId={postId}
        label="コメントを書く"
        onSubmit={(draft) => send(draft)}
      />
      <ul className="divide-y divide-line" aria-live="polite">
        {threads.map((comment) => (
          <li
            key={comment.id}
            id={`comment-${comment.id}`}
            className={cn(
              "relative animate-rise rounded-lg pt-4 pb-2 transition-shadow duration-1000",
              comment.replyTo && "ml-10",
              targetId === comment.id && "ring-2 ring-accent",
              picked?.includes(comment.id) &&
                "bg-accent/15 ring-4 ring-accent/15",
            )}
          >
            {/* 選んでいる間は、コメントの全体が選ぶボタンになる */}
            {picked && (
              <button
                type="button"
                aria-label={`${comment.author.name}のコメントを選ぶ: ${comment.text || "画像・ステッカー"}`}
                aria-pressed={picked.includes(comment.id)}
                onClick={() => togglePick(comment.id)}
                className="absolute inset-0 z-10 cursor-pointer rounded-lg"
              />
            )}
            {picked && !comment.replyTo && threadIds(comment).length > 1 && (
              <button
                type="button"
                onClick={() => setPicked(threadIds(comment))}
                className={cn(subButton, "relative z-20 mb-3 text-sm")}
              >
                この会話をまとめて選ぶ
              </button>
            )}
            <AuthorLine
              author={comment.author}
              createdAt={comment.createdAt}
              byGemma={comment.byGemma}
            />
            <div className="ml-12.5">
              {comment.replyTo && (
                <p className="text-sm text-mute">
                  {comment.toNames.join("、")}への返信
                </p>
              )}
              {comment.text && (
                <p className="leading-relaxed break-words whitespace-pre-wrap">
                  <MentionText
                    text={comment.text}
                    mentions={comment.mentions}
                  />
                </p>
              )}
              {comment.sticker !== undefined && (
                <StickerImage sticker={comment.sticker} className="my-1" />
              )}
              {comment.image && (
                <a href={comment.image} target="_blank" rel="noreferrer">
                  <Image
                    src={comment.image}
                    alt={`${comment.author.name}が付けた画像`}
                    width={320}
                    height={240}
                    unoptimized
                    className="my-2 max-h-80 w-auto max-w-full rounded-xl"
                  />
                </a>
              )}
              {comment.quotedId && (
                <CommentQuote quotedId={comment.quotedId} postId={postId} />
              )}
              <div className="mt-1 -ml-2.5 flex flex-wrap items-center gap-x-0.5">
                <ReactionBar
                  url={`${url}/${comment.id}/like`}
                  reactions={comment.reactions}
                  onChange={(reactions) =>
                    setComments((prev) =>
                      prev.map((c) =>
                        c.id === comment.id ? { ...c, reactions } : c,
                      ),
                    )
                  }
                />
                <div className="flex shrink-0">
                  <button
                    type="button"
                    aria-expanded={replyingTo === comment.id}
                    onClick={() => {
                      setReplyingTo(
                        replyingTo === comment.id ? null : comment.id,
                      );
                      setAlsoIds([]);
                    }}
                    className={smallButton}
                  >
                    返信
                  </button>
                  {!isSecret && (
                    <Link
                      href={`/admin/posts/new?${quoteQuery(postId, comment.id)}`}
                      className={smallButton}
                    >
                      引用
                    </Link>
                  )}
                  <Link
                    href={`/dm?${quoteQuery(postId, comment.id)}`}
                    className={smallButton}
                  >
                    DM
                  </Link>
                  {comment.canDelete && (
                    <button
                      type="button"
                      onClick={() => remove(comment.id)}
                      className={smallButton}
                    >
                      削除
                    </button>
                  )}
                </div>
              </div>
              {replyingTo === comment.id && replyForm(comment)}
            </div>
          </li>
        ))}
      </ul>
      {(isWriting || waitingCount > 0) && (
        <div className="py-3 text-sm text-mute" role="status">
          <FontAwesomeIcon icon={faSpinner} className="mr-1.5 animate-spin" />
          {waitingCount > 0 ? "返事" : "コメント"}を待っています...
        </div>
      )}
      {picked && (
        <div className="sticky bottom-16 z-30 -mx-4 flex min-h-20 flex-wrap items-center gap-2 bg-ink px-4 py-3">
          <p role="status" className="min-w-0 flex-1 text-sm text-mute">
            {chosen.length === 0
              ? `載せるコメントを押してください（${talkQuoteLimit}個まで）`
              : `${chosen.length}個 選んでいます`}
          </p>
          <button
            type="button"
            onClick={() => setPicked(null)}
            className={subButton}
          >
            やめる
          </button>
          {chosen.length > 0 && (
            <Link
              href={`/admin/posts/new?${talkQuery(
                postId,
                chosen.map((c) => c.id),
              )}`}
              className={primaryButton}
            >
              投稿を書く
            </Link>
          )}
        </div>
      )}
      <ErrorMessage message={error} />
      {failed && (
        <div className="my-3 space-y-2">
          <ErrorMessage message={failed.message} />
          <button
            type="button"
            onClick={() => askReply(failed.id)}
            className={subButton}
          >
            もう一度、返事をもらう
          </button>
        </div>
      )}
      {isOwner && (
        <button
          type="button"
          disabled={isWriting}
          onClick={askMore}
          className={cn(subButton, "mt-3")}
        >
          ほかのユーザーにも読んでもらう
        </button>
      )}
    </section>
  );
};

export default Comments;
