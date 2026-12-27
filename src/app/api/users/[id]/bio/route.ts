import { NextResponse } from "next/server";
import { writeBio } from "@/lib/aiWriter";
import { denyIfTooMany, denyUnlessCanEditUser } from "@/lib/auth";
import { aiErrorResponse, errorResponse } from "@/lib/apiError";
import { readSocial, updateSocial } from "@/lib/social";

type Context = { params: Promise<{ id: string }> };

// [POST] /api/users/[id]/bio 自己紹介を本人に書いてもらい、保存する
export const POST = async (_req: Request, { params }: Context) => {
  const { id } = await params;
  const denied = await denyUnlessCanEditUser(id);
  if (denied) return denied;
  const tooMany = await denyIfTooMany("ask");
  if (tooMany) return tooMany;
  try {
    const social = await readSocial();
    const user = social.users.find((u) => u.id === id);
    if (!user) return errorResponse("ユーザーが見つかりませんでした", 404);
    const bio = await writeBio(user, social);
    await updateSocial((latest) => {
      const target = latest.users.find((u) => u.id === id);
      if (target) target.bio = bio;
    });
    return NextResponse.json({ bio });
  } catch (e) {
    return aiErrorResponse(e, "自己紹介の作成に失敗しました");
  }
};
