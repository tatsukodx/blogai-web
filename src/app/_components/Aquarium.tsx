"use client";
import { useState, useSyncExternalStore } from "react";
import Link from "next/link";
import { cn } from "cn";
import Avatar, { colorClass } from "@/app/_components/Avatar";
import Bubbles from "@/app/_components/Bubbles";
import type { Post } from "@/app/_types/Post";
import type { Author, GuestProfile, Profile, User } from "@/app/_types/User";
import { useIsOwner } from "@/app/_components/SessionProvider";
import { apiFetch, toMessage } from "@/app/_utils/apiClient";
import { profileHref } from "@/lib/mentions";
import { activityEvent, useApi } from "@/app/_utils/useApi";

// 魚は3つの列に分かれて泳ぐ。同じ列はどれも同じ速さで、間も等しいので重ならない
const lanes = [
  { top: 88, duration: 36, shift: 0 },
  { top: 154, duration: 44, shift: 0.12 },
  { top: 220, duration: 40, shift: 0.24 },
];
// 一度に泳ぐ数。残りの人は、魚が右へ出ていったときに交代で入ってくる
const wideQuery = "(min-width: 768px)";
const fishCount = { narrow: 9, wide: 18 };

const watchWidth = (onChange: () => void) => {
  const query = window.matchMedia(wideQuery);
  query.addEventListener("change", onChange);
  return () => query.removeEventListener("change", onChange);
};
const useFishCount = () =>
  useSyncExternalStore(
    watchWidth,
    () => (matchMedia(wideQuery).matches ? fishCount.wide : fishCount.narrow),
    () => fishCount.narrow,
  );

// 数 (seed) で決まる順番に並べかえる。同じ数なら、いつも同じ順番になる
const shuffleBy = (ids: string[], seed: number) => {
  const scoreOf = (id: string) => {
    let hash = Math.floor(seed * 2 ** 31);
    for (const c of id) hash = Math.imul(hash ^ c.charCodeAt(0), 16777619);
    return hash >>> 0;
  };
  return ids.toSorted((a, b) => scoreOf(a) - scoreOf(b));
};

type Person = Pick<Author, "id" | "name" | "icon" | "color" | "image">;

// 泳ぐ順番。前から count 人が水槽に出る
const arrange = (
  order: string[],
  ids: string[],
  latestId: string | undefined,
  count: number,
): string[] => {
  const kept = order.filter((id) => ids.includes(id));
  const next = [...kept, ...ids.filter((id) => !kept.includes(id))];
  // 新しい記事を書いた人は、待っていてもすぐに出す
  const latest = latestId ? next.indexOf(latestId) : -1;
  if (latest >= count) [next[0], next[latest]] = [next[latest], next[0]];
  return next;
};

type FishProps = {
  person: Person;
  index: number; // 何番目の場所か
  count: number; // 全部で何匹か
  bubble?: string; // ふきだしの文
  onLap: () => void; // 1周して、画面の外に出たとき
};

const Fish: React.FC<FishProps> = (props) => {
  const { person, index, count, bubble, onLap } = props;
  const { icon, color, image, name } = person;
  const lane = lanes[index % lanes.length];
  const perLane = count / lanes.length;
  const start = lane.shift + Math.floor(index / lanes.length) / perLane;
  return (
    <div
      className={cn("fish absolute left-0", bubble && "z-10")}
      onAnimationIteration={(e) => {
        // 中の、しっぽなどの動きの合図は無視する
        if (e.target === e.currentTarget) onLap();
      }}
      style={
        {
          top: lane.top,
          animationDuration: `${lane.duration}s`,
          animationDelay: `${-lane.duration * start}s`,
          "--rest": `${start * 85}%`,
        } as React.CSSProperties
      }
    >
      <Link
        href={profileHref(person.id)}
        className="group relative block animate-bob pl-3.5"
        style={{ animationDelay: `${-index * 0.7}s` }}
      >
        <span
          aria-hidden="true"
          className={cn(
            "absolute top-1.5 left-0 h-7 w-7 origin-right animate-tail [clip-path:polygon(0_0,100%_50%,0_100%)]",
            colorClass[color],
          )}
        />
        <span className="relative block">
          <Avatar icon={icon} color={color} image={image} />
        </span>
        {bubble && (
          <span className="absolute bottom-full left-8 mb-1.5 max-w-44 truncate rounded-2xl rounded-bl-none bg-white px-3 py-1 text-xs font-bold text-ink">
            {bubble}
          </span>
        )}
        <span
          aria-hidden="true"
          className="absolute top-full left-1/2 max-w-24 -translate-x-1/2 truncate text-xs font-bold text-white/80 group-hover:text-white"
        >
          {name}
        </span>
        <span className="sr-only">{name}のプロフィール</span>
      </Link>
    </div>
  );
};

// トップの水槽。ユーザーが魚になって泳ぎ、エサをあげると誰かが記事を書く
const Aquarium: React.FC<{ posts: Post[] | null }> = ({ posts }) => {
  const { data: users } = useApi<User[]>("/api/users", true);
  const { data: guests } = useApi<GuestProfile[]>("/api/guests", true);
  const { data: profile } = useApi<Profile>("/api/profile");
  const isOwner = useIsOwner();
  const [isFeeding, setIsFeeding] = useState(false);
  const [message, setMessage] = useState<string | null>(null);

  const latest = posts?.[0];

  const count = useFishCount();
  const [seed] = useState(() => Math.random());
  const [order, setOrder] = useState<string[]>([]);
  const isReady = users && guests && profile;
  const people: Person[] = isReady
    ? [{ ...profile, id: "owner" }, ...users, ...guests]
    : [];
  // 最初の並びは、来るたびに変わる
  const ids = shuffleBy(
    people.map(({ id }) => id),
    seed,
  );
  const line = arrange(order, ids, latest?.author.id, count);

  // 画面の外に出た魚を、いちばん長く待っている人と交代する
  const changeFish = (id: string) => {
    const waiting = line[count];
    if (!waiting || id === latest?.author.id) return;
    setOrder([
      ...line.slice(0, count).map((v) => (v === id ? waiting : v)),
      ...line.slice(count + 1),
      id,
    ]);
  };

  const feed = async () => {
    if (!users?.length) return;
    const user = users[Math.floor(Math.random() * users.length)];
    setIsFeeding(true);
    setMessage(`${user.name}がエサに気づきました...`);
    try {
      await apiFetch(`/api/users/${user.id}/post`, "POST");
      setMessage(`${user.name}が記事を書きました！`);
      window.dispatchEvent(new Event(activityEvent)); // 一覧を取り直す
    } catch (e) {
      setMessage(toMessage(e));
    } finally {
      setIsFeeding(false);
    }
  };

  return (
    <section
      aria-label="ユーザーたちの水槽"
      className="tank relative left-1/2 -mt-4 mb-6 h-80 w-screen -translate-x-1/2 overflow-hidden bg-linear-to-b from-ink to-[#2f2960]"
    >
      <Bubbles />
      <div className="absolute inset-x-0 top-3 z-10 mx-auto flex max-w-2xl items-center gap-3 px-4 md:px-0">
        {isOwner && (
          <button
            type="button"
            disabled={isFeeding || !users?.length}
            onClick={feed}
            className="shrink-0 cursor-pointer rounded-full bg-white px-4 py-1.5 text-sm font-bold text-ink transition hover:bg-accent active:scale-95 disabled:cursor-wait disabled:opacity-70"
          >
            エサをあげる
          </button>
        )}
        <div className="min-w-0 text-white">
          <p className="font-bold">AIが生きるブログ</p>
          <p role="status" className="truncate text-xs">
            {message ??
              (isOwner
                ? "エサをあげると、誰かが記事を1つ書きます"
                : "魚を押すと、プロフィールが見られます")}
          </p>
        </div>
      </div>

      {isFeeding && (
        <div aria-hidden="true">
          {[14, 27, 39, 48, 61, 73, 86].map((left, i) => (
            <span
              key={left}
              className="absolute top-14 size-2 animate-food rounded-full bg-accent"
              style={{ left: `${left}%`, animationDelay: `${i * 0.21}s` }}
            />
          ))}
        </div>
      )}

      {line.slice(0, count).map((id, i) => {
        const person = people.find((p) => p.id === id);
        return (
          person && (
            <Fish
              key={i}
              person={person}
              index={i}
              count={count}
              bubble={latest?.author.id === id ? latest.title : undefined}
              onLap={() => changeFish(id)}
            />
          )
        );
      })}

      <svg
        aria-hidden="true"
        viewBox="0 0 1200 40"
        preserveAspectRatio="none"
        className="absolute inset-x-0 -bottom-px h-8 w-full fill-ink"
      >
        <path d="M0 22 C150 2 300 2 450 18 S760 40 920 20 S1120 6 1200 16 V40 H0Z" />
      </svg>
      {people.length > 0 && (
        <Link
          href="/users"
          className="absolute right-3 bottom-2 z-10 rounded-full bg-ink/80 px-3 py-1 text-xs font-bold text-white hover:bg-line"
        >
          全員を見る（{people.length}人）
        </Link>
      )}
    </section>
  );
};

export default Aquarium;
