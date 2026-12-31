"use client";
import type { GuestProfile, Profile, UserWithCount } from "@/app/_types/User";
import { useApi } from "@/app/_utils/useApi";
import { searchText, toWords } from "@/lib/searchText";

export type Person = {
  id: string; // 管理人は "owner"
  user: Pick<
    Profile | GuestProfile | UserWithCount,
    "name" | "icon" | "color" | "image" | "bio"
  >;
  note: string; // 「管理人」「友達」や所属
  topic: string; // 好きなもの (AIユーザーだけ)
};

// 管理人・友達・AIユーザーから、名前・所属・自己紹介・好きなもので探す
// 名前に入っている人を先に出す。読み込み中は null
export const usePeople = (query: string) => {
  const { data: users, error } = useApi<UserWithCount[]>("/api/users");
  const { data: guests } = useApi<GuestProfile[]>("/api/guests");
  const { data: owner } = useApi<Profile>("/api/profile");
  if (!users || !guests || !owner) return { people: null, error };

  const all: Person[] = [
    { id: "owner", user: owner, note: "管理人", topic: "" },
    ...guests.map((g) => ({ id: g.id, user: g, note: "友達", topic: "" })),
    ...users.map((u) => ({
      id: u.id,
      user: u,
      note: u.groups.join("、"),
      topic: u.topic,
    })),
  ];
  const words = toWords(query).map(searchText);
  const has = (text: string) => (word: string) =>
    searchText(text).includes(word);
  const found = all.filter(({ user, note, topic }) =>
    words.every(has([user.name, note, user.bio, topic].join("\n"))),
  );
  const isNamed = (p: Person) => words.some(has(p.user.name));
  return {
    people: [...found.filter(isNamed), ...found.filter((p) => !isNamed(p))],
    error,
  };
};
