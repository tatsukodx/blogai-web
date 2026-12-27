import { NextResponse } from "next/server";
import { userLimits, type UserWithCount } from "@/app/_types/User";
import { denyUnlessOwner, getSession } from "@/lib/auth";
import { errorResponse, readJson } from "@/lib/apiError";
import { saveAvatar } from "@/lib/avatar";
import { readSocial, updateSocial } from "@/lib/social";
import { parseUserInput, validateUser } from "@/lib/validators";

export const dynamic = "force-dynamic";

// [GET] /api/users ユーザーの一覧
export const GET = async () => {
  try {
    const { users, authors } = await readSocial();
    const isOwner = (await getSession())?.role === "owner";
    const authorIds = Object.values(authors);
    const result: UserWithCount[] = users.map((user) => ({
      ...user,
      // 口調などの設定は管理人にだけ見せる。関係も、画面に出る1文目だけにする
      ...(!isOwner && {
        style: "",
        relations: user.relations.map((r) => ({
          ...r,
          label: r.label.split("。")[0],
        })),
      }),
      postCount: authorIds.filter((id) => id === user.id).length,
    }));
    return NextResponse.json(result);
  } catch (e) {
    console.error(e);
    return errorResponse("ユーザーの取得に失敗しました", 500);
  }
};

// [POST] /api/users ユーザーを増やす
export const POST = async (req: Request) => {
  const denied = await denyUnlessOwner();
  if (denied) return denied;
  const input = parseUserInput(await readJson(req));
  if (!input) return errorResponse("リクエストの形式が正しくありません", 400);
  const message = validateUser(input);
  if (message) return errorResponse(message, 400);

  try {
    const id = crypto.randomUUID();
    const image = await saveAvatar(id, input.image, null);
    if (image === undefined) {
      return errorResponse("アイコン画像を読み取れませんでした", 400);
    }
    const user = await updateSocial((social) => {
      if (social.users.length >= userLimits.count) return null;
      const added = { ...input, id, image };
      social.users.push(added);
      return added;
    });
    if (!user) {
      return errorResponse(`ユーザーは${userLimits.count}人までです`, 400);
    }
    return NextResponse.json(user);
  } catch (e) {
    console.error(e);
    return errorResponse("ユーザーの作成に失敗しました", 500);
  }
};
