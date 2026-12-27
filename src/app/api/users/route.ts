import { NextResponse } from "next/server";
import { userLimits, type User, type UserWithCount } from "@/app/_types/User";
import { canEditUser, getSession, getViewerId, viewerIdOf } from "@/lib/auth";
import { errorResponse, readJson } from "@/lib/apiError";
import { toClientUser } from "@/lib/clientUser";
import { deleteAvatar, saveAvatar } from "@/lib/avatar";
import {
  applyGroupChanges,
  checkGroupChanges,
  parseGroupChanges,
} from "@/lib/groupChanges";
import { readSocial, updateSocial } from "@/lib/social";
import { parseUserInput, validateUser } from "@/lib/validators";

export const dynamic = "force-dynamic";

// [GET] /api/users ユーザーの一覧
export const GET = async () => {
  try {
    const { users, authors } = await readSocial();
    const viewerId = await getViewerId();
    const authorIds = Object.values(authors);
    const result: UserWithCount[] = users.map((user) => ({
      ...toClientUser(user),
      canEdit: canEditUser(user, viewerId),
      // 口調などの設定は、直せる人にだけ見せる。関係も、画面に出る1文目だけにする
      ...(!canEditUser(user, viewerId) && {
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
  const session = await getSession();
  if (!session) return errorResponse("ログインし直してください", 401);
  const isOwner = session.role === "owner";
  const viewerId = viewerIdOf(session);
  const body = await readJson(req);
  const input = parseUserInput(body);
  const others = parseGroupChanges(body);
  if (!input || !others)
    return errorResponse("リクエストの形式が正しくありません", 400);
  const message = validateUser(input);
  if (message) return errorResponse(message, 400);

  try {
    // 上限なら、画像を保存する前に断る
    const overMessage = (users: User[]) => {
      if (users.length >= userLimits.count) {
        return `ユーザーは全部で${userLimits.count}人までです`;
      }
      const mine = users.filter((u) => u.createdBy === viewerId).length;
      return !isOwner && mine >= userLimits.countPerFriend
        ? `1人が作れるユーザーは${userLimits.countPerFriend}人までです`
        : null;
    };
    const current = await readSocial();
    const early =
      overMessage(current.users) ??
      checkGroupChanges(current, others, viewerId);
    if (early) return errorResponse(early, 400);
    const id = crypto.randomUUID();
    const image = await saveAvatar(id, input.image, null);
    if (image === undefined) {
      return errorResponse("アイコン画像を読み取れませんでした", 400);
    }
    const result = await updateSocial((social) => {
      const over = overMessage(social.users);
      if (over) return { error: over };
      applyGroupChanges(social, others);
      const added: User = {
        ...input,
        id,
        image,
        ...(!isOwner && { createdBy: viewerId }),
      };
      social.users.push(added);
      return { added: toClientUser(added) };
    });
    if (result.error) {
      await deleteAvatar(id);
      return errorResponse(result.error, 400);
    }
    return NextResponse.json(result.added);
  } catch (e) {
    console.error(e);
    return errorResponse("ユーザーの作成に失敗しました", 500);
  }
};
