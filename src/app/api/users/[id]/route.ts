import { NextResponse } from "next/server";
import { denyUnlessCanEditUser, getViewerId } from "@/lib/auth";
import { errorResponse, readJson } from "@/lib/apiError";
import { deleteAvatar, saveAvatar } from "@/lib/avatar";
import { toClientUser } from "@/lib/clientUser";
import {
  applyBackRelations,
  checkBackRelations,
  parseBackRelations,
} from "@/lib/backRelations";
import { removeDmImages } from "@/lib/dm";
import {
  applyGroupChanges,
  checkGroupChanges,
  parseGroupChanges,
} from "@/lib/groupChanges";
import { isSameGroup } from "@/lib/groups";
import { readSocial, updateSocial } from "@/lib/social";
import { parseUserInput, validateUser } from "@/lib/validators";

type Context = { params: Promise<{ id: string }> };

// [PUT] /api/users/[id] ユーザーの設定を変更する
export const PUT = async (req: Request, { params }: Context) => {
  const { id } = await params;
  const denied = await denyUnlessCanEditUser(id);
  if (denied) return denied;
  const body = await readJson(req);
  const input = parseUserInput(body);
  // 本人の所属は input のほうを使う
  const others = parseGroupChanges(body)?.filter((o) => o.userId !== id);
  const backs = parseBackRelations(body);
  if (!input || !others || !backs)
    return errorResponse("リクエストの形式が正しくありません", 400);
  const message = validateUser(input);
  if (message) return errorResponse(message, 400);

  try {
    const before = await readSocial();
    const current = before.users.find((u) => u.id === id);
    if (!current) return errorResponse("ユーザーが見つかりませんでした", 404);
    const viewerId = await getViewerId();
    const othersError =
      checkGroupChanges(before, others, viewerId) ??
      checkBackRelations(before, backs, viewerId, id);
    if (othersError) return errorResponse(othersError, 400);
    const image = await saveAvatar(id, input.image, current.image);
    if (image === undefined) {
      return errorResponse("アイコン画像を読み取れませんでした", 400);
    }
    const user = await updateSocial((social) => {
      const index = social.users.findIndex((u) => u.id === id);
      if (index < 0) return null;
      applyGroupChanges(social, others);
      // 相互の関係を消したら、相手側からも消す (片方だけの関係なら自分だけ)
      const removedIds = social.users[index].relations
        .filter((r) => r.auto || r.mutual !== false)
        .map((r) => r.userId)
        .filter((userId) => !input.relations.some((r) => r.userId === userId));
      for (const other of social.users) {
        if (!removedIds.includes(other.id)) continue;
        // 同じ所属の人どうしは、それぞれの編集画面で別々に決める
        if (isSameGroup(input, other)) continue;
        other.relations = other.relations.filter((r) => r.userId !== id);
      }
      social.users[index] = {
        ...input,
        id,
        image,
        createdBy: social.users[index].createdBy,
      };
      applyBackRelations(social, id, backs);
      return toClientUser(social.users[index]);
    });
    if (!user) return errorResponse("ユーザーが見つかりませんでした", 404);
    return NextResponse.json(user);
  } catch (e) {
    console.error(e);
    return errorResponse("ユーザーの変更に失敗しました", 500);
  }
};

// [DELETE] /api/users/[id] ユーザーを削除する (書いた記事は残す)
export const DELETE = async (_req: Request, { params }: Context) => {
  const { id } = await params;
  const denied = await denyUnlessCanEditUser(id);
  if (denied) return denied;
  try {
    const dmImages: string[] = [];
    const found = await updateSocial((social) => {
      if (!social.users.some((u) => u.id === id)) return false;
      social.users = social.users
        .filter((u) => u.id !== id)
        .map((u) => ({
          ...u,
          relations: u.relations.filter((r) => r.userId !== id),
        }));
      for (const chats of Object.values(social.chats)) {
        for (const m of chats[id]?.messages ?? []) {
          if (m.image) dmImages.push(m.image);
        }
        delete chats[id];
      }
      for (const key of Object.keys(social.aiChats)) {
        if (key.split("|").includes(id)) delete social.aiChats[key];
      }
      for (const postId of Object.keys(social.likes)) {
        social.likes[postId] = social.likes[postId].filter((u) => u !== id);
        delete social.reactions[postId]?.[id];
      }
      for (const postId of Object.keys(social.comments)) {
        social.comments[postId] = social.comments[postId]
          .filter((c) => c.userId !== id)
          .map((c) => ({ ...c, likes: c.likes.filter((u) => u !== id) }));
      }
      return true;
    });
    if (!found) return errorResponse("ユーザーが見つかりませんでした", 404);
    await removeDmImages(dmImages);
    await deleteAvatar(id);
    return NextResponse.json({ msg: "ユーザーを削除しました。" });
  } catch (e) {
    console.error(e);
    return errorResponse("ユーザーの削除に失敗しました", 500);
  }
};
