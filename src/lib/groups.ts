import { userLimits, type User } from "@/app/_types/User";

// 「アビドス対策委員会」などの所属。ハッシュタグのように名前だけで管理し、
// 同じ名前を付けたユーザーどうしが仲間になる

type Member = Pick<User, "id" | "groups">;

export const cleanGroupName = (name: string) =>
  name
    .replace(/[\s\p{C}]+/gu, " ")
    .trim()
    .slice(0, userLimits.group);

// 使われている所属の名前。人数の多い順
export const groupNames = (users: Member[]): string[] => {
  const counts = new Map<string, number>();
  for (const name of users.flatMap((u) => u.groups)) {
    counts.set(name, (counts.get(name) ?? 0) + 1);
  }
  return [...counts].sort((a, b) => b[1] - a[1]).map(([name]) => name);
};

export const isSameGroup = (a: Pick<User, "groups">, b: Pick<User, "groups">) =>
  a.groups.some((name) => b.groups.includes(name));

export const groupHref = (name: string) =>
  `/users?group=${encodeURIComponent(name)}`;
