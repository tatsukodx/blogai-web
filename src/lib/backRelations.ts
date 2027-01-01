import { userLimits, type BackRelation } from "@/app/_types/User";
import { canEditUser } from "@/lib/auth";
import type { Social } from "@/lib/social";

// 編集画面から届いた「相手から見た、この人との関係」を確かめて、相手の設定に書きこむ

const maxChanges = 2000; // おかしな大きさのデータは受け取らない

// 形が違えば null。送られてこなければ、変更なしとして扱う
export const parseBackRelations = (body: unknown): BackRelation[] | null => {
  const backs = (body as { backs?: unknown } | null)?.backs ?? [];
  if (!Array.isArray(backs) || backs.length > maxChanges) return null;
  const changes: BackRelation[] = [];
  for (const item of backs) {
    const { userId, label } = (item ?? {}) as Partial<BackRelation>;
    if (typeof userId !== "string" || typeof label !== "string") return null;
    changes.push({ userId, label: label.trim() });
  }
  return changes;
};

// 直せない人や、長すぎる関係があれば、エラーメッセージを返す
// myId は編集している本人。新しく作るときは無い
export const checkBackRelations = (
  { users }: Social,
  backs: BackRelation[],
  viewerId: string,
  myId?: string,
): string | null => {
  for (const { userId, label } of backs) {
    const user = users.find((u) => u.id === userId);
    if (!user) continue; // 編集している間に消された人
    if (!canEditUser(user, viewerId)) {
      return `${user.name}からの関係は変えられません。変えられるのは、自分が作ったユーザーだけです`;
    }
    if (label.length > userLimits.relation) {
      return `${user.name}からの関係は${userLimits.relation}文字以内で入力してください。`;
    }
    const own = user.relations.filter((r) => !r.auto && r.userId !== myId);
    if (label && own.length >= userLimits.relations) {
      return `${user.name}の関係がいっぱいです。1人${userLimits.relations}人までです`;
    }
  }
  return null;
};

// 本人の設定を social に入れたあとで呼ぶ。空の関係は、相手の設定から消す
export const applyBackRelations = (
  social: Social,
  myId: string,
  backs: BackRelation[],
) => {
  const mine = social.users.find((u) => u.id === myId)?.relations ?? [];
  for (const { userId, label } of backs) {
    const other = social.users.find((u) => u.id === userId);
    if (!other || userId === myId) continue;
    const toOther = mine.find((r) => r.userId === userId);
    const old = other.relations.find((r) => r.userId === myId && !r.auto);
    // 本人側が「片方だけ」か空なら、相手に書いたことを本人側へ写さない
    const isOneWay =
      toOther?.auto && old
        ? old.mutual === false
        : !toOther || toOther.mutual === false;
    const next = {
      userId: myId,
      label,
      ...(isOneWay && { mutual: false }),
    };
    other.relations = [
      ...other.relations.filter((r) => r.userId !== myId),
      ...(label ? [next] : []),
    ];
  }
};
