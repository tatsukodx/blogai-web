import { NextResponse } from "next/server";
import { sessionCookie } from "@/lib/session";

// [POST] /api/logout ログインの Cookie を消す
export const POST = async () => {
  const res = NextResponse.json({ msg: "ログアウトしました" });
  res.cookies.delete(sessionCookie);
  return res;
};
