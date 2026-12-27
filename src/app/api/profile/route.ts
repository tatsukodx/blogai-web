import { NextResponse } from "next/server";
import { profileLimits, userIcons, type Profile } from "@/app/_types/User";
import { denyUnlessOwner } from "@/lib/auth";
import { errorResponse, readJson } from "@/lib/apiError";
import { saveAvatar } from "@/lib/avatar";
import { parseProfile } from "@/lib/validators";
import { readSocial, updateSocial } from "@/lib/social";

export const dynamic = "force-dynamic";

// [GET] /api/profile 管理人のプロフィール
export const GET = async () => {
  try {
    return NextResponse.json((await readSocial()).owner);
  } catch (e) {
    console.error(e);
    return errorResponse("プロフィールの取得に失敗しました", 500);
  }
};

// [PUT] /api/profile 管理人のプロフィールを変更する
export const PUT = async (req: Request) => {
  const denied = await denyUnlessOwner();
  if (denied) return denied;
  const { input, message } = parseProfile(
    await readJson(req),
    ["owner", ...userIcons],
    profileLimits.name,
  );
  if (!input) return errorResponse(message, 400);
  try {
    const current = (await readSocial()).owner.image;
    const image = await saveAvatar("owner", input.image, current);
    if (image === undefined) {
      return errorResponse("アイコン画像を読み取れませんでした", 400);
    }
    const owner: Profile = { ...input, image };
    await updateSocial((social) => {
      social.owner = owner;
    });
    return NextResponse.json(owner);
  } catch (e) {
    console.error(e);
    return errorResponse("プロフィールの変更に失敗しました", 500);
  }
};
