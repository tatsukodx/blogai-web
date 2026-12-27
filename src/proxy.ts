import { NextResponse, type NextRequest } from "next/server";
import { canFriendUse } from "@/lib/access";
import { readToken, sessionCookie } from "@/lib/session";

// 303 は「見るだけのページへ移る」の意味 (送ったデータは持っていかない)
// すべてのページと API の入口。合言葉を入れていない人はログイン画面へ送る
export const proxy = (req: NextRequest) => {
  const { pathname, search } = req.nextUrl;
  const isApi = pathname.startsWith("/api/");
  const isLogin = pathname === "/login" || pathname === "/api/login";
  const session = readToken(req.cookies.get(sessionCookie)?.value);

  if (!session) {
    if (isLogin) return NextResponse.next();
    if (isApi) {
      return NextResponse.json(
        { error: "ログインし直してください" },
        { status: 401 },
      );
    }
    const url = new URL("/login", req.url);
    if (pathname !== "/") url.searchParams.set("next", pathname + search);
    return NextResponse.redirect(url, 303);
  }
  if (pathname === "/login") {
    return NextResponse.redirect(new URL("/", req.url), 303);
  }
  if (isLogin || pathname === "/api/logout") return NextResponse.next();
  if (session.role !== "owner" && !canFriendUse(req.method, pathname)) {
    return isApi
      ? NextResponse.json(
          { error: "管理人だけが使える機能です" },
          { status: 403 },
        )
      : NextResponse.redirect(new URL("/", req.url), 303);
  }
  return NextResponse.next();
};

export const config = {
  // 画面の部品 (CSS・JavaScript) と、最初から入っている画像は除く
  matcher: ["/((?!_next/static|_next/image|images/|favicon.ico).*)"],
};
