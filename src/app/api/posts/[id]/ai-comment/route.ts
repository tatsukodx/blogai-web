import { after, NextResponse } from "next/server";
import { addComments, continueTalk, firstReaders } from "@/lib/addComments";
import { aiErrorResponse, errorResponse } from "@/lib/apiError";
import { denyUnlessCanSee, denyUnlessOwner, getViewerId } from "@/lib/auth";
import { readSocial, toComments } from "@/lib/social";

export const dynamic = "force-dynamic";

type Context = { params: Promise<{ id: string }> };

const readersPerRequest = 4; // 「もっと」と頼まれたとき。1つもない記事には、もっと大勢で来る

// [GET] /api/posts/[id]/ai-comment コメントの一覧
export const GET = async (_req: Request, { params }: Context) => {
  const { id } = await params;
  const denied = await denyUnlessCanSee(id);
  if (denied) return denied;
  try {
    return NextResponse.json(
      toComments(await readSocial(), id, await getViewerId()),
    );
  } catch (e) {
    console.error(e);
    return errorResponse("コメントの取得に失敗しました", 500);
  }
};

// [POST] /api/posts/[id]/ai-comment ユーザーたちにコメントを書いてもらう
export const POST = async (_req: Request, { params }: Context) => {
  const { id } = await params;
  const denied = (await denyUnlessOwner()) ?? (await denyUnlessCanSee(id));
  if (denied) return denied;
  try {
    const since = new Date().toISOString();
    const isFirst = !(await readSocial()).comments[id]?.length;
    const social = await addComments(
      id,
      isFirst ? firstReaders() : readersPerRequest,
    );
    after(() => continueTalk(id, since));
    return NextResponse.json(toComments(social, id, "me"));
  } catch (e) {
    return aiErrorResponse(e, "コメントの作成に失敗しました");
  }
};
