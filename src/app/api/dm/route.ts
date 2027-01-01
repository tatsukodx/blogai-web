import { NextResponse } from "next/server";
import type { DmList } from "@/app/_types/User";
import { errorResponse, readJson } from "@/lib/apiError";
import { getViewerId } from "@/lib/auth";
import { byName } from "@/lib/byName";
import { getChat, isUnread } from "@/lib/dm";
import { readSocial, toAuthor, updateSocial } from "@/lib/social";

export const dynamic = "force-dynamic";

// [GET] /api/dm 自分のDMの一覧。やりとりが新しい順で、まだ話していない人は後ろに名前順
export const GET = async () => {
  try {
    const viewerId = await getViewerId();
    const social = await readSocial();
    const conversations = social.users
      .map((u) => {
        const chat = getChat(social, viewerId, u.id);
        return {
          user: toAuthor(social, u.id),
          last: chat.messages.at(-1) ?? null,
          isUnread: isUnread(chat),
        };
      })
      .sort(
        (a, b) =>
          (b.last?.createdAt ?? "").localeCompare(a.last?.createdAt ?? "") ||
          byName(a.user, b.user),
      );
    return NextResponse.json({
      canReceive: !social.dmOff.includes(viewerId),
      conversations,
    } satisfies DmList);
  } catch (e) {
    console.error(e);
    return errorResponse("DMの取得に失敗しました", 500);
  }
};

// [PUT] /api/dm 向こうからのDMを受け取るかどうかを切り替える
export const PUT = async (req: Request) => {
  const body = (await readJson(req)) as { canReceive?: unknown } | null;
  const canReceive = body?.canReceive;
  if (typeof canReceive !== "boolean") {
    return errorResponse("リクエストの形式が正しくありません", 400);
  }
  try {
    const viewerId = await getViewerId();
    await updateSocial((social) => {
      social.dmOff = social.dmOff.filter((id) => id !== viewerId);
      if (!canReceive) social.dmOff.push(viewerId);
    });
    return NextResponse.json({ canReceive });
  } catch (e) {
    console.error(e);
    return errorResponse("設定の変更に失敗しました", 500);
  }
};
