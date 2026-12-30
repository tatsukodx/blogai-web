import { NextResponse } from "next/server";
import { errorResponse } from "@/lib/apiError";
import { getViewerId } from "@/lib/auth";
import { copyDm, previewDm } from "@/lib/dmQuote";
import { checkQuote, checkTalk, loadQuotes } from "@/lib/quotes";
import { readSocial } from "@/lib/social";

export const dynamic = "force-dynamic";

// [GET] /api/quotes?quote=記事のID&comment=コメントのID 引用の枠に出す中身
// ?quote=記事のID&talk=コメントのID,... コメント欄の会話を引用するとき
// ?dm=相手のID&messages=吹き出しのID,... 記事に載せる自分のDMの見本
export const GET = async (req: Request) => {
  const params = new URL(req.url).searchParams;
  try {
    const social = await readSocial();
    const viewerId = await getViewerId();
    const dmUserId = params.get("dm");
    if (dmUserId) {
      const messages = copyDm(social, viewerId, {
        userId: dmUserId,
        messageIds: (params.get("messages") ?? "").split(","),
      });
      return messages
        ? NextResponse.json(previewDm(social, viewerId, messages, dmUserId))
        : errorResponse("載せるDMが見つかりませんでした", 404);
    }
    const talk = params.get("talk");
    const ref = talk
      ? await checkTalk(social, params.get("quote"), talk.split(","), viewerId)
      : await checkQuote(
          social,
          params.get("quote"),
          params.get("comment"),
          viewerId,
          true,
        );
    const quote = ref && (await loadQuotes([ref], social, viewerId))(ref);
    return quote
      ? NextResponse.json(quote)
      : errorResponse("引用するものが見つかりませんでした", 404);
  } catch (e) {
    console.error(e);
    return errorResponse("引用の取得に失敗しました", 500);
  }
};
