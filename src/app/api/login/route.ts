import { NextResponse } from "next/server";
import { guestNameLimit } from "@/app/_types/User";
import { errorResponse, readJson } from "@/lib/apiError";
import { countUp, readCount, removeOldCounters } from "@/lib/counter";
import {
  checkPassword,
  createToken,
  sessionCookie,
  sessionDays,
} from "@/lib/session";
import {
  cleanName,
  ensureGuest,
  findGuestByCode,
  isNameUsed,
} from "@/lib/guests";
import { readSocial } from "@/lib/social";

const maxFailures = 10; // 15分間に間違えてよい回数
const lockMinutes = 15;

// [POST] /api/login 合言葉を確かめて、ログインの Cookie を渡す
export const POST = async (req: Request) => {
  const body = (await readJson(req)) as {
    password?: unknown;
    name?: unknown;
    code?: unknown; // 引き継ぎコード (前に使ったことがある友達だけ)
  } | null;
  if (typeof body?.password !== "string" || typeof body.name !== "string") {
    return errorResponse("リクエストの形式が正しくありません", 400);
  }
  try {
    // 総当たりを防ぐため、間違えた回数を接続元ごとに数える
    const address =
      req.headers.get("x-forwarded-for")?.split(",")[0].trim() || "unknown";
    const failureId = `login:${address}`;
    if ((await readCount(failureId)) >= maxFailures) {
      return errorResponse(
        `間違いが続いたので、${lockMinutes}分ほど待ってから試してください`,
        429,
      );
    }
    const role = checkPassword(body.password);
    if (!role) {
      await countUp(failureId, lockMinutes);
      return errorResponse("合言葉が違います", 401);
    }

    const social = await readSocial();
    let id: string = crypto.randomUUID();
    let name = social.owner.name;
    const code = typeof body.code === "string" ? body.code.trim() : "";
    if (role === "friend" && code) {
      const found = findGuestByCode(social, code);
      if (!found) {
        await countUp(failureId, lockMinutes);
        return errorResponse("引き継ぎコードが違います", 401);
      }
      id = found[0].slice("guest:".length);
      name = found[1].name;
    } else if (role === "friend") {
      name = cleanName(body.name);
      if (!name || name.length > guestNameLimit) {
        return errorResponse(
          `名前を1〜${guestNameLimit}文字で入力してください`,
          400,
        );
      }
      // なりすましを防ぐ
      if (isNameUsed(social, name)) {
        return errorResponse(
          "その名前はもう使われています。本人なら、引き継ぎコードも入れてください",
          400,
        );
      }
      await ensureGuest({ role, id, name });
    }
    await removeOldCounters();
    const res = NextResponse.json({ role });
    res.cookies.set(sessionCookie, createToken({ role, id, name }), {
      httpOnly: true,
      secure: process.env.NODE_ENV === "production",
      sameSite: "lax",
      path: "/",
      maxAge: sessionDays * 24 * 60 * 60,
    });
    return res;
  } catch (e) {
    console.error(e);
    return errorResponse("ログインできませんでした", 500);
  }
};
