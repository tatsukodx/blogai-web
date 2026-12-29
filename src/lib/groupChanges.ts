import { userLimits, type GroupChange } from "@/app/_types/User";
import { canEditUser } from "@/lib/auth";
import { cleanGroupName } from "@/lib/groups";
import type { Social } from "@/lib/social";

// 編集画面から届いた「ほかのユーザーの所属の変更」を確かめて、反映する

const maxChanges = 2000; // おかしな大きさのデータは受け取らない

// 形が違えば null。送られてこなければ、変更なしとして扱う
export const parseGroupChanges = (body: unknown): GroupChange[] | null => {
  const others = (body as { others?: unknown } | null)?.others ?? [];
  if (!Array.isArray(others) || others.length > maxChanges) return null;
  const changes: GroupChange[] = [];
  for (const item of others) {
    const { userId, groups } = (item ?? {}) as Partial<GroupChange>;
    if (
      typeof userId !== "string" ||
      !Array.isArray(groups) ||
      !groups.every((g) => typeof g === "string")
    ) {
      return null;
    }
    changes.push({
      userId,
      groups: [...new Set(groups.map(cleanGroupName).filter(Boolean))],
    });
  }
  return changes;
};

// 直せない人や、所属が多すぎる人がいれば、エラーメッセージを返す
export const checkGroupChanges = (
  { users }: Social,
  changes: GroupChange[],
  viewerId: string,
): string | null => {
  for (const { userId, groups } of changes) {
    const user = users.find((u) => u.id === userId);
    if (!user) continue; // 編集している間に消された人
    if (!canEditUser(user, viewerId)) {
      return `${user.name}の所属は変えられません。変えられるのは、自分が作ったユーザーだけです`;
    }
    if (groups.length > userLimits.groups) {
      return `${user.name}の所属が多すぎます。1人${userLimits.groups}つまでです`;
    }
  }
  return null;
};

export const applyGroupChanges = (social: Social, changes: GroupChange[]) => {
  for (const { userId, groups } of changes) {
    const user = social.users.find((u) => u.id === userId);
    if (user) user.groups = groups;
  }
};
