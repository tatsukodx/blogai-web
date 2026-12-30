// 引用するものを URL で渡すときの形。?quote=記事のID&comment=コメントのID
export const quoteQuery = (postId: string, commentId?: string) =>
  new URLSearchParams({
    quote: postId,
    ...(commentId && { comment: commentId }),
  }).toString();

// コメント欄の会話を引用するとき。?quote=記事のID&talk=コメントのID,...
export const talkQuery = (postId: string, commentIds: string[]) =>
  commentIds.length === 1
    ? quoteQuery(postId, commentIds[0])
    : new URLSearchParams({
        quote: postId,
        talk: commentIds.join(","),
      }).toString();

// 上の URL から、引用の中身を取ってくる API の住所を作る。引用がなければ null
export const quoteApi = (params: URLSearchParams) => {
  const postId = params.get("quote");
  if (!postId) return null;
  const talk = params.get("talk");
  return `/api/quotes?${
    talk
      ? talkQuery(postId, talk.split(","))
      : quoteQuery(postId, params.get("comment") ?? undefined)
  }`;
};
