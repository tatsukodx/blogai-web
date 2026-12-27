import { randomInt } from "node:crypto";
import type { Guest } from "@/app/_types/User";
import type { Session } from "@/lib/session";
import { readSocial, updateSocial, type Social } from "@/lib/social";

// 友達のプロフィール。初めてログインしたときに作る

export const guestIdOf = (session: Session) => `guest:${session.id}`;

// 別の端末で続きから使うためのコード。見まちがえやすい文字 (0とO、1とI など) は使わない
const letters = "23456789ABCDEFGHJKLMNPQRSTUVWXYZ";
const newCode = () =>
  Array.from({ length: 12 }, () => letters[randomInt(letters.length)]).join("");

export const newGuest = (name: string): Guest => ({
  name,
  bio: "",
  icon: "unknown",
  color: "slate",
  image: null,
  code: newCode(),
});

// この友達のプロフィールを返す。まだ無ければ作る (管理人なら null)
export const ensureGuest = async (session: Session): Promise<Guest | null> => {
  if (session.role === "owner") return null;
  const id = guestIdOf(session);
  const found = (await readSocial()).guests[id];
  if (found?.code) return found;
  return updateSocial((social) => {
    const current = social.guests[id];
    if (current?.code) return current;
    const made = newGuest(session.name);
    // 前の版で作られた、コードの無いプロフィールは中身を引き継ぐ
    return (social.guests[id] = current
      ? { ...made, ...current, code: made.code }
      : made);
  });
};

export const findGuestByCode = (social: Social, input: string) => {
  const code = input.toUpperCase().replace(/[^0-9A-Z]/g, "");
  return code
    ? Object.entries(social.guests).find(([, guest]) => guest.code === code)
    : undefined;
};

// 同じ名前の人がいないか。exceptId は本人
export const isNameUsed = (social: Social, name: string, exceptId?: string) =>
  [social.owner, ...social.users].some((u) => u.name === name) ||
  Object.entries(social.guests).some(
    ([id, guest]) => id !== exceptId && guest.name === name,
  );

export const cleanName = (name: string) =>
  name.replace(/[\s\p{C}]+/gu, " ").trim();
