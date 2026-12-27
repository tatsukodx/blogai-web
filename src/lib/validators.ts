import {
  appearances,
  userColors,
  userIcons,
  userLimits,
  type Relation,
  type UserInput,
  profileLimits,
  type UserColor,
} from "@/app/_types/User";
import { cleanGroupName } from "@/lib/groups";
import { isHashtagName } from "@/lib/hashtags";
import { isUploadedImage } from "@/lib/postImages";

// 入力チェック。画面 (フォーム) と API の両方から使う

export type PostInput = {
  title: string;
  content: string;
  coverImageURL: string;
};

export type PostErrors = Partial<Record<keyof PostInput, string>>;

const isHttpsUrl = (value: string): boolean => {
  try {
    return new URL(value).protocol === "https:";
  } catch {
    return false;
  }
};

export const validatePost = (input: PostInput): PostErrors => {
  const errors: PostErrors = {};
  const title = input.title.trim();
  if (title.length < 2 || title.length > 50) {
    errors.title = "タイトルは2文字以上50文字以内で入力してください。";
  }
  const content = input.content.trim();
  if (content.length < 1 || content.length > 5000) {
    errors.content = "本文は1文字以上5000文字以内で入力してください。";
  }
  // カバー画像は無くてもよい (文字だけの投稿になる)
  const cover = input.coverImageURL.trim();
  if (cover && !isUploadedImage(cover) && !isHttpsUrl(cover)) {
    errors.coverImageURL = "https:// から始まる画像のURLを入力してください。";
  }
  return errors;
};

// 問題がなければ null、あればエラーメッセージを返す
export const validateCategoryName = (name: string): string | null =>
  isHashtagName(name.trim())
    ? null
    : "2文字以上16文字以内で、空白や記号を入れずに入力してください。";

// API に届いた JSON を PostInput の形に整える (形が違えば null)
export const parsePostInput = (body: unknown): PostInput | null => {
  if (typeof body !== "object" || body === null) return null;
  const { title, content, coverImageURL } = body as Record<string, unknown>;
  if (
    typeof title !== "string" ||
    typeof content !== "string" ||
    typeof coverImageURL !== "string"
  ) {
    return null;
  }
  return {
    title: title.trim(),
    content: content.trim(),
    coverImageURL: coverImageURL.trim(),
  };
};

// ユーザーの設定を確かめる。問題があればエラーメッセージを返す
export const validateUser = (input: UserInput): string | null => {
  const check = (label: string, value: string, max: number) =>
    value.trim().length < 1 || value.trim().length > max
      ? `${label}は1文字以上${max}文字以内で入力してください。`
      : null;
  if (input.topic.trim().length > userLimits.topic) {
    return `好きなものは${userLimits.topic}文字以内で入力してください。`;
  }
  if (input.bio.trim().length > userLimits.bio) {
    return `自己紹介は${userLimits.bio}文字以内で入力してください。`;
  }
  if (input.groups.length > userLimits.groups) {
    return `所属は${userLimits.groups}つまでです。`;
  }
  if (input.relations.length > userLimits.relations) {
    return `関係は${userLimits.relations}人までです。`;
  }
  const relationIds = input.relations.map((r) => r.userId);
  if (new Set(relationIds).size !== relationIds.length) {
    return "同じ相手との関係が2つあります。1つにまとめてください。";
  }
  return (
    check("名前", input.name, userLimits.name) ??
    check("性格と口調", input.style, userLimits.style) ??
    input.relations
      .map((r) => check("関係", r.label, userLimits.relation))
      .find((message) => message !== null) ??
    null
  );
};

const isRelation = (value: unknown): value is Relation => {
  if (typeof value !== "object" || value === null) return false;
  const { userId, label } = value as Partial<Relation>;
  return typeof userId === "string" && !!userId && typeof label === "string";
};

export const parseUserInput = (body: unknown): UserInput | null => {
  if (typeof body !== "object" || body === null) return null;
  const {
    name,
    style,
    topic,
    appear = "normal",
    groups = [],
    relations,
    bio,
    icon,
    color,
    image,
  } = body as Partial<UserInput>;
  if (
    typeof name !== "string" ||
    typeof style !== "string" ||
    typeof topic !== "string" ||
    !Object.hasOwn(appearances, appear) ||
    !Array.isArray(groups) ||
    !groups.every((g) => typeof g === "string") ||
    !Array.isArray(relations) ||
    !relations.every(isRelation) ||
    typeof bio !== "string" ||
    !icon ||
    !userIcons.includes(icon) ||
    !color ||
    !Object.hasOwn(userColors, color) ||
    (image !== null && typeof image !== "string")
  ) {
    return null;
  }
  return {
    name: name.trim(),
    style: style.trim(),
    topic: topic.trim(),
    appear,
    groups: [...new Set(groups.map(cleanGroupName).filter(Boolean))],
    relations: relations.map(({ userId, label, mutual, auto }) => ({
      userId,
      label: label.trim(),
      ...(mutual === false && { mutual }),
      ...(auto === true && { auto }),
    })),
    bio: bio.trim(),
    icon,
    color,
    image,
  };
};

// プロフィールの入力チェック。管理人と友達で共通 (選べるアイコンと名前の長さだけ違う)
export const parseProfile = <Icon extends string>(
  body: unknown,
  icons: readonly Icon[],
  nameLimit: number,
) => {
  const data = (body ?? {}) as Record<string, unknown>;
  const { image } = data;
  const icon = icons.find((i) => i === data.icon);
  const color = (Object.keys(userColors) as UserColor[]).find(
    (c) => c === data.color,
  );
  if (
    typeof data.name !== "string" ||
    typeof data.bio !== "string" ||
    !icon ||
    !color ||
    (image !== null && typeof image !== "string")
  ) {
    return { message: "リクエストの形式が正しくありません" };
  }
  const name = data.name.replace(/[\s\p{C}]+/gu, " ").trim();
  const bio = data.bio.trim();
  if (!name || name.length > nameLimit) {
    return {
      message: `名前は1文字以上${nameLimit}文字以内で入力してください。`,
    };
  }
  if (bio.length > profileLimits.bio) {
    return {
      message: `自己紹介は${profileLimits.bio}文字以内で入力してください。`,
    };
  }
  return { input: { name, bio, icon, color, image }, message: "" };
};
