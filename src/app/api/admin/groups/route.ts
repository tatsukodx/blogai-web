import { NextResponse } from "next/server";
import { errorResponse, readJson } from "@/lib/apiError";
import { denyUnlessOwner } from "@/lib/auth";
import { cleanGroupName } from "@/lib/groups";
import { updateSocial } from "@/lib/social";

// 所属は、ユーザーそれぞれが持っている名前の一覧なので、全員分をまとめて直す

const readBody = async (req: Request) => {
  const body = (await readJson(req)) as Record<string, unknown> | null;
  const textOf = (value: unknown) => (typeof value === "string" ? value : "");
  return { name: textOf(body?.name), newName: textOf(body?.newName) };
};

// [PUT] /api/admin/groups 所属の名前を変える。すでにある名前なら1つにまとめる
export const PUT = async (req: Request) => {
  const denied = await denyUnlessOwner();
  if (denied) return denied;
  const { name, newName: input } = await readBody(req);
  const newName = cleanGroupName(input);
  if (!name || !newName) {
    return errorResponse("所属の名前を入力してください", 400);
  }
  try {
    const count = await updateSocial((social) => {
      const members = social.users.filter((u) => u.groups.includes(name));
      for (const user of members) {
        user.groups = [
          ...new Set(user.groups.map((g) => (g === name ? newName : g))),
        ];
      }
      return members.length;
    });
    if (count === 0) return errorResponse("所属が見つかりませんでした", 404);
    return NextResponse.json({ name: newName });
  } catch (e) {
    console.error(e);
    return errorResponse("所属の変更に失敗しました", 500);
  }
};

// [DELETE] /api/admin/groups 所属を消す。ユーザーと、書いた関係は残る
export const DELETE = async (req: Request) => {
  const denied = await denyUnlessOwner();
  if (denied) return denied;
  const { name } = await readBody(req);
  try {
    const count = await updateSocial((social) => {
      const members = social.users.filter((u) => u.groups.includes(name));
      for (const user of members) {
        user.groups = user.groups.filter((g) => g !== name);
      }
      return members.length;
    });
    if (count === 0) return errorResponse("所属が見つかりませんでした", 404);
    return NextResponse.json({ msg: "所属を削除しました。" });
  } catch (e) {
    console.error(e);
    return errorResponse("所属の削除に失敗しました", 500);
  }
};
