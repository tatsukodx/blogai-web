// 画像の置き場所。Supabase Storage (画像専用の倉庫) に、ファイルとして保存する
// SUPABASE_SECRET_KEY が無ければ使わず、これまで通りデータベースに保存する (imageFile.ts)

const bucket = "blogai-images"; // 倉庫の中の入れもの。最初に使うときに自動で作る
const timeout = 15_000;

// プロジェクトの住所は、データベースの接続先 (postgres.〇〇) の〇〇から分かる
const baseUrl = (): string | null => {
  if (process.env.SUPABASE_URL) {
    return process.env.SUPABASE_URL.trim().replace(/\/+$/, "");
  }
  try {
    const { username, hostname } = new URL(process.env.DATABASE_URL ?? "");
    const ref =
      /^postgres\.(\w+)$/.exec(decodeURIComponent(username))?.[1] ??
      /^db\.(\w+)\.supabase\.co$/.exec(hostname)?.[1];
    return ref ? `https://${ref}.supabase.co` : null;
  } catch {
    return null;
  }
};
const secretKey = () => process.env.SUPABASE_SECRET_KEY?.trim();

export const hasStorage = () => !!secretKey() && !!baseUrl();

const request = async (path: string, init: RequestInit = {}) => {
  const key = secretKey()!;
  const send = (extra: Record<string, string>) =>
    fetch(`${baseUrl()}/storage/v1/${path}`, {
      ...init,
      headers: { ...init.headers, apikey: key, ...extra },
      signal: AbortSignal.timeout(timeout),
      cache: "no-store",
    });
  // 新しい形の鍵 (sb_secret_) は apikey だけで送る決まり。古い形の鍵は両方いる
  return send(key.startsWith("sb_") ? {} : { Authorization: `Bearer ${key}` });
};

const fail = async (what: string, response: Response) =>
  new Error(
    `${what}: ${response.status} ${(await response.text()).slice(0, 200)}`,
  );

const createBucket = async () => {
  const response = await request("bucket", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    // public: false なので、鍵が無い人は住所を知っていても見られない
    body: JSON.stringify({ id: bucket, name: bucket, public: false }),
  });
  // すでにあるときのエラーは気にしない。本当に無ければ、次の保存で失敗する
  if (!response.ok) await response.text();
};

export const uploadFile = async (
  key: string,
  data: Uint8Array<ArrayBuffer>,
  type: string,
): Promise<void> => {
  const upload = () =>
    request(`object/${bucket}/${key}`, {
      method: "POST",
      headers: { "Content-Type": type, "x-upsert": "true" },
      body: data,
    });
  let response = await upload();
  if (!response.ok) {
    await response.text();
    await createBucket();
    response = await upload();
  }
  if (!response.ok) throw await fail("画像の保存", response);
};

// 無ければ null
export const downloadFile = async (key: string): Promise<Buffer | null> => {
  const response = await request(`object/authenticated/${bucket}/${key}`);
  if (response.ok) return Buffer.from(await response.arrayBuffer());
  // Storage は、ファイルが無いときも 400 を返す
  if (response.status === 404 || response.status === 400) return null;
  throw await fail("画像の読み込み", response);
};

export const removeFile = async (key: string): Promise<void> => {
  const response = await request(`object/${bucket}`, {
    method: "DELETE",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ prefixes: [key] }),
  });
  if (!response.ok) throw await fail("画像の削除", response);
};

export type StoredFile = { key: string; size: number };

// フォルダの中のファイルを全部調べる (片づけ用)
export const listFiles = async (folder: string): Promise<StoredFile[]> => {
  const files: StoredFile[] = [];
  const limit = 1000;
  for (let offset = 0; ; offset += limit) {
    const response = await request(`object/list/${bucket}`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        prefix: folder,
        limit,
        offset,
        sortBy: { column: "name", order: "asc" },
      }),
    });
    if (!response.ok) throw await fail("画像の一覧", response);
    const page = (await response.json()) as {
      name: string;
      metadata: { size?: number } | null;
    }[];
    for (const { name, metadata } of page) {
      files.push({ key: `${folder}/${name}`, size: metadata?.size ?? 0 });
    }
    if (page.length < limit) return files;
  }
};
