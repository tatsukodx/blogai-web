// 引用するものを URL で渡すときの形。?quote=記事のID&comment=コメントのID
export const quoteQuery = (postId: string, commentId?: string) =>
  new URLSearchParams({
    quote: postId,
    ...(commentId && { comment: commentId }),
  }).toString();

// 上の URL から、引用の中身を取ってくる API の住所を作る。引用がなければ null
export const quoteApi = (params: URLSearchParams) => {
  const postId = params.get("quote");
  return postId
    ? `/api/quotes?${quoteQuery(postId, params.get("comment") ?? undefined)}`
    : null;
};
