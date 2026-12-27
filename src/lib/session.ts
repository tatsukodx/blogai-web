import { createHash, createHmac, timingSafeEqual } from "node:crypto";

// ログインの状態。改ざんできないよう、署名を付けて Cookie に入れる

export const sessionCookie = "blogai_session";
export const sessionDays = 90;

export type Role = "owner" | "friend";
export type Session = { role: Role; id: string; name: string };

const sha256 = (text: string) => createHash("sha256").update(text).digest();

// 署名の鍵。合言葉を変えると鍵も変わり、全員がログインし直しになる
// 合言葉だけだと Cookie から推測されるおそれがあるので、長くて秘密の接続文字列も混ぜる
const key = () => {
  const { DATABASE_URL, OWNER_PASSWORD, FRIEND_PASSWORD } = process.env;
  if (!DATABASE_URL || !OWNER_PASSWORD || !FRIEND_PASSWORD) return null;
  return sha256(
    JSON.stringify([DATABASE_URL, OWNER_PASSWORD, FRIEND_PASSWORD]),
  );
};

const sign = (body: string, secret: Buffer) =>
  createHmac("sha256", secret).update(body).digest();

export const createToken = (session: Session): string => {
  const secret = key();
  if (!secret) throw new Error("合言葉などの環境変数が設定されていません");
  const expiresAt = Date.now() + sessionDays * 24 * 60 * 60 * 1000;
  const body = Buffer.from(JSON.stringify({ ...session, expiresAt })).toString(
    "base64url",
  );
  return `${body}.${sign(body, secret).toString("base64url")}`;
};

export const readToken = (token: string | undefined): Session | null => {
  const secret = key();
  const [body, signature] = token?.split(".") ?? [];
  if (!secret || !body || !signature) return null;
  const expected = sign(body, secret);
  const actual = Buffer.from(signature, "base64url");
  if (actual.length !== expected.length || !timingSafeEqual(actual, expected)) {
    return null;
  }
  try {
    const { role, id, name, expiresAt } = JSON.parse(
      Buffer.from(body, "base64url").toString("utf-8"),
    );
    return expiresAt > Date.now() ? { role, id, name } : null;
  } catch {
    return null;
  }
};

// 合言葉を調べる。かかる時間から推測されないよう、長さをそろえてから比べる
export const checkPassword = (password: string): Role | null => {
  const { OWNER_PASSWORD, FRIEND_PASSWORD } = process.env;
  const matches = (expected: string | undefined) =>
    !!expected && timingSafeEqual(sha256(password), sha256(expected));
  if (matches(OWNER_PASSWORD)) return "owner";
  if (matches(FRIEND_PASSWORD)) return "friend";
  return null;
};
