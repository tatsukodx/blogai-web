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
import { readSocial } from "@/lib/social";

const maxFailures = 10; // 15分間に間違えてよい回数
const lockMinutes = 15;

// [POST] /api/login 合言葉を確かめて、ログインの Cookie を渡す
export const POST = async (req: Request) => {
  const body = (await readJson(req)) as {
    password?: unknown;
    name?: unknown;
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
    let name = social.owner.name;
    if (role === "friend") {
      name = body.name.replace(/[\s\p{C}]+/gu, " ").trim();
      if (!name || name.length > guestNameLimit) {
        return errorResponse(
          `名前を1〜${guestNameLimit}文字で入力してください`,
          400,
        );
      }
      // なりすましを防ぐ
      const used = [social.owner, ...social.users].map((u) => u.name);
      if (used.includes(name)) {
        return errorResponse("その名前はブログの住人が使っています", 400);
      }
    }
    await removeOldCounters();
    const res = NextResponse.json({ role });
    res.cookies.set(
      sessionCookie,
      createToken({ role, id: crypto.randomUUID(), name }),
      {
        httpOnly: true,
        secure: process.env.NODE_ENV === "production",
        sameSite: "lax",
        path: "/",
        maxAge: sessionDays * 24 * 60 * 60,
      },
    );
    return res;
  } catch (e) {
    console.error(e);
    return errorResponse("ログインできませんでした", 500);
  }
};
