import { NextResponse } from "next/server";
import type { GuestProfile } from "@/app/_types/User";
import { errorResponse } from "@/lib/apiError";
import { getSession, viewerIdOf } from "@/lib/auth";
import { byName } from "@/lib/byName";
import { ensureGuest } from "@/lib/guests";
import { readSocial } from "@/lib/social";

export const dynamic = "force-dynamic";

// [GET] /api/guests 友達の一覧。引き継ぎコードは、本人と管理人にだけ見せる
export const GET = async () => {
  try {
    const session = await getSession();
    if (!session) return errorResponse("ログインし直してください", 401);
    await ensureGuest(session); // 前からログインしている友達にもプロフィールを作る
    const viewerId = viewerIdOf(session);
    const { guests } = await readSocial();
    const result = Object.entries(guests).map(
      ([id, { code, ...guest }]): GuestProfile => {
        const canEdit = viewerId === "me" || viewerId === id;
        return { ...guest, id, canEdit, ...(canEdit && { code }) };
      },
    );
    return NextResponse.json(result.sort(byName));
  } catch (e) {
    console.error(e);
    return errorResponse("友達の取得に失敗しました", 500);
  }
};
