import { NextResponse } from "next/server";
import { guestNameLimit, userIcons } from "@/app/_types/User";
import { errorResponse, readJson } from "@/lib/apiError";
import { denyUnlessOwner, getViewerId } from "@/lib/auth";
import { deleteAvatar, saveAvatar } from "@/lib/avatar";
import { removeDmImages } from "@/lib/dm";
import { isNameUsed } from "@/lib/guests";
import { readSocial, updateSocial } from "@/lib/social";
import { parseProfile } from "@/lib/validators";

type Context = { params: Promise<{ id: string }> };

// [PUT] /api/guests/[id] 友達のプロフィールを変更する (本人と管理人だけ)
export const PUT = async (req: Request, { params }: Context) => {
  const uuid = (await params).id;
  const id = `guest:${uuid}`;
  const viewerId = await getViewerId();
  if (viewerId !== "me" && viewerId !== id) {
    return errorResponse("変えられるのは、自分のプロフィールだけです", 403);
  }
  const { input, message } = parseProfile(
    await readJson(req),
    ["unknown", ...userIcons],
    guestNameLimit,
  );
  if (!input) return errorResponse(message, 400);
  try {
    const social = await readSocial();
    const current = social.guests[id];
    if (!current) return errorResponse("友達が見つかりませんでした", 404);
    const used = "その名前は、ほかの人が使っています";
    if (isNameUsed(social, input.name, id)) return errorResponse(used, 400);
    const image = await saveAvatar(uuid, input.image, current.image);
    if (image === undefined) {
      return errorResponse("アイコン画像を読み取れませんでした", 400);
    }
    const result = await updateSocial((latest) => {
      const guest = latest.guests[id];
      if (!guest || isNameUsed(latest, input.name, id)) return null;
      return (latest.guests[id] = { ...input, image, code: guest.code });
    });
    if (!result) return errorResponse(used, 400);
    return NextResponse.json({ ...result, id, canEdit: true });
  } catch (e) {
    console.error(e);
    return errorResponse("プロフィールの変更に失敗しました", 500);
  }
};

// [DELETE] /api/guests/[id] 使っていない友達を一覧から消す (管理人だけ)
// 書いた記事とコメントは残る。本人がまた来れば、新しいプロフィールができる
export const DELETE = async (_req: Request, { params }: Context) => {
  const denied = await denyUnlessOwner();
  if (denied) return denied;
  const uuid = (await params).id;
  const id = `guest:${uuid}`;
  try {
    const dmImages: string[] = [];
    const found = await updateSocial((social) => {
      if (!social.guests[id]) return false;
      delete social.guests[id];
      delete social.notices[id];
      delete social.noticeReadAt[id];
      for (const chat of Object.values(social.chats[id] ?? {})) {
        dmImages.push(...chat.messages.flatMap((m) => m.image ?? []));
      }
      delete social.chats[id];
      delete social.nextDmAt[id];
      delete social.nextReplyAt[id];
      social.dmOff = social.dmOff.filter((v) => v !== id);
      for (const user of social.users) {
        user.relations = user.relations.filter((r) => r.userId !== id);
      }
      return true;
    });
    if (!found) return errorResponse("友達が見つかりませんでした", 404);
    await removeDmImages(dmImages);
    await deleteAvatar(uuid);
    return NextResponse.json({ msg: "友達を一覧から消しました。" });
  } catch (e) {
    console.error(e);
    return errorResponse("友達の削除に失敗しました", 500);
  }
};
