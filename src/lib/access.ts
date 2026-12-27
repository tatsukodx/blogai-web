// 友達 (管理人以外) が開けないページと、送ってよい操作

const ownerPages = [
  /^\/admin(\/|$)/,
  /^\/dm(\/|$)/,
  /^\/users\/new$/,
  /^\/users\/[^/]+\/edit$/,
  /^\/api\/admin(\/|$)/,
  /^\/api\/dm(\/|$)/,
];

// 見る以外の操作は、ここに書いたものだけを許す
const friendActions = [
  /^\/api\/posts\/[^/]+\/like$/,
  /^\/api\/posts\/[^/]+\/ai-comment\/[^/]+\/like$/,
  /^\/api\/posts\/[^/]+\/comments(\/[^/]+(\/reply)?)?$/,
  /^\/api\/activity$/,
];

export const canFriendUse = (method: string, pathname: string): boolean => {
  if (ownerPages.some((page) => page.test(pathname))) return false;
  if (method === "GET" || method === "HEAD") return true;
  if (method === "PUT") return false;
  return friendActions.some((action) => action.test(pathname));
};
