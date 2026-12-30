// 友達 (管理人以外) が開けるページと、送ってよい操作
// 「自分の記事か」「自分が作ったユーザーか」は、それぞれの API で確かめる

const postId = "[0-9a-f-]{36}";

// 管理画面のうち、友達も使うもの (記事を書く・直す)
const friendPages = [
  /^\/admin\/posts\/new$/,
  new RegExp(`^/admin/posts/${postId}$`),
];
const ownerPages = [/^\/admin(\/|$)/, /^\/api\/admin(\/|$)/];

// 見る以外の操作は、ここに書いたものだけを許す
const friendActions: [method: string, path: RegExp][] = [
  ["POST", /^\/api\/posts\/[^/]+\/like$/],
  ["POST", /^\/api\/posts\/[^/]+\/ai-comment\/[^/]+\/like$/],
  ["POST", /^\/api\/posts\/[^/]+\/comments(\/[^/]+\/reply)?$/],
  ["DELETE", /^\/api\/posts\/[^/]+\/comments\/[^/]+$/],
  ["POST", /^\/api\/activity$/],
  ["POST", /^\/api\/notices$/],
  ["PUT", /^\/api\/dm(\/[^/]+)?$/],
  ["POST", /^\/api\/dm\/[^/]+$/],
  ["POST", /^\/api\/dm\/[^/]+\/reaction$/],
  ["DELETE", /^\/api\/dm\/[^/]+$/],
  ["POST", /^\/api\/stickers$/],
  ["DELETE", /^\/api\/stickers\/[^/]+$/],
  ["POST", /^\/api\/admin\/(posts|images)$/],
  ["PUT", /^\/api\/admin\/posts\/[^/]+$/],
  ["DELETE", /^\/api\/admin\/posts\/[^/]+$/],
  ["POST", /^\/api\/users(\/describe|\/[^/]+\/(bio|post))?$/],
  ["PUT", /^\/api\/users\/[^/]+$/],
  ["DELETE", /^\/api\/users\/[^/]+$/],
  ["PUT", /^\/api\/guests\/[^/]+$/],
];

export const canFriendUse = (method: string, pathname: string): boolean => {
  if (method === "GET" || method === "HEAD") {
    return (
      friendPages.some((page) => page.test(pathname)) ||
      !ownerPages.some((page) => page.test(pathname))
    );
  }
  return friendActions.some(
    ([allowed, path]) => allowed === method && path.test(pathname),
  );
};
