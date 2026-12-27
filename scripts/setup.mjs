// 公開用のデータベース (Supabase) に表を作り、パソコンにある記事などを引っ越す
//   npm run setup                         … 表を作り、となりの next-blog-app から引っ越す
//   npm run setup -- C:\...\next-blog-app … 引っ越し元のフォルダを指定する
//   npm run setup -- --replace            … 公開側のデータを消して、引っ越し直す
import { existsSync, readdirSync, readFileSync } from "node:fs";
import path from "node:path";
import { DatabaseSync } from "node:sqlite";
import pg from "pg";

const args = process.argv.slice(2);
const isReplace = args.includes("--replace");
const source = path.resolve(
  args.find((a) => !a.startsWith("--")) ?? "../next-blog-app",
);

const stop = (message) => {
  console.error(`\n[中止] ${message}`);
  process.exit(1);
};

// ---- 設定を確かめる (値は表示しない) ----
const { DATABASE_URL, GEMINI_API_KEY, OWNER_PASSWORD, FRIEND_PASSWORD } =
  process.env;
if (!DATABASE_URL?.startsWith("postgres")) {
  stop(".env の DATABASE_URL に、Supabase の接続文字列を入れてください。");
}
if (DATABASE_URL.includes("[YOUR-PASSWORD]")) {
  stop(
    "DATABASE_URL の [YOUR-PASSWORD] を、データベースのパスワードに置き換えてください。",
  );
}
if (!GEMINI_API_KEY) stop(".env の GEMINI_API_KEY が空です。");
if ((OWNER_PASSWORD ?? "").length < 12) {
  stop(".env の OWNER_PASSWORD は12文字以上にしてください。");
}
if ((FRIEND_PASSWORD ?? "").length < 8) {
  stop(".env の FRIEND_PASSWORD は8文字以上にしてください。");
}
if (OWNER_PASSWORD === FRIEND_PASSWORD) {
  stop("OWNER_PASSWORD と FRIEND_PASSWORD は、違うものにしてください。");
}
if (!existsSync(path.join(source, "dev.db"))) {
  stop(`引っ越し元が見つかりません: ${path.join(source, "dev.db")}`);
}

// prisma/schema.prisma と同じ形の表
// 最後の ROW LEVEL SECURITY は、Supabase の公開 API から読まれないようにするため
const tables = [
  "Post",
  "Category",
  "PostCategory",
  "AppState",
  "StoredImage",
  "Counter",
];
const createTables = `
CREATE TABLE IF NOT EXISTS "Post" (
  "id" TEXT PRIMARY KEY, "title" TEXT NOT NULL, "content" TEXT NOT NULL,
  "coverImageURL" TEXT NOT NULL,
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updatedAt" TIMESTAMP(3) NOT NULL
);
CREATE TABLE IF NOT EXISTS "Category" (
  "id" TEXT PRIMARY KEY, "name" TEXT NOT NULL,
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updatedAt" TIMESTAMP(3) NOT NULL
);
CREATE UNIQUE INDEX IF NOT EXISTS "Category_name_key" ON "Category"("name");
CREATE TABLE IF NOT EXISTS "PostCategory" (
  "id" TEXT PRIMARY KEY,
  "postId" TEXT NOT NULL REFERENCES "Post"("id") ON DELETE CASCADE ON UPDATE CASCADE,
  "categoryId" TEXT NOT NULL REFERENCES "Category"("id") ON DELETE CASCADE ON UPDATE CASCADE,
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updatedAt" TIMESTAMP(3) NOT NULL
);
CREATE INDEX IF NOT EXISTS "PostCategory_postId_idx" ON "PostCategory"("postId");
CREATE TABLE IF NOT EXISTS "AppState" (
  "id" TEXT PRIMARY KEY, "version" INTEGER NOT NULL DEFAULT 1, "value" JSONB NOT NULL
);
CREATE TABLE IF NOT EXISTS "StoredImage" ("id" TEXT PRIMARY KEY, "data" BYTEA NOT NULL);
CREATE TABLE IF NOT EXISTS "Counter" (
  "id" TEXT PRIMARY KEY, "count" INTEGER NOT NULL, "expiresAt" TIMESTAMP(3) NOT NULL
);
${tables.map((t) => `ALTER TABLE "${t}" ENABLE ROW LEVEL SECURITY;`).join("\n")}
`;

// ---- 引っ越し元を読む (読むだけで、書き換えない) ----
const local = new DatabaseSync(path.join(source, "dev.db"), { readOnly: true });
const rows = Object.fromEntries(
  ["Post", "Category", "PostCategory"].map((t) => [
    t,
    local.prepare(`SELECT * FROM "${t}"`).all(),
  ]),
);
local.close();
const socialPath = path.join(source, "data", "social.json");
const social = existsSync(socialPath)
  ? JSON.parse(readFileSync(socialPath, "utf-8"))
  : null;
const images = ["avatars", "images"].flatMap((folder) => {
  const directory = path.join(source, "data", folder);
  if (!existsSync(directory)) return [];
  return readdirSync(directory).map((name) => ({
    id: `${folder}/${name}`,
    data: readFileSync(path.join(directory, name)),
  }));
});

// ---- 公開側へ書き込む。途中で失敗したら、全部なかったことにする ----
const url = new URL(DATABASE_URL);
const host = url.hostname;
const isLocal = ["localhost", "127.0.0.1"].includes(host);
url.searchParams.delete("sslmode");
const client = new pg.Client({
  connectionString: url.href,
  ssl: isLocal ? false : { rejectUnauthorized: false },
  connectionTimeoutMillis: 15_000,
});
const insert = async (table, items) => {
  for (const item of items) {
    const columns = Object.keys(item);
    const values = columns.map((c) =>
      c === "createdAt" || c === "updatedAt"
        ? new Date(item[c]).toISOString()
        : item[c],
    );
    await client.query(
      `INSERT INTO "${table}" (${columns.map((c) => `"${c}"`).join(", ")})
       VALUES (${columns.map((_, i) => `$${i + 1}`).join(", ")})`,
      values,
    );
  }
};

try {
  console.log(`接続しています: ${host}`);
  await client.connect();
  await client.query("BEGIN");
  await client.query(createTables);
  const { rows: found } = await client.query(
    `SELECT (SELECT count(*) FROM "Post") + (SELECT count(*) FROM "AppState") AS n`,
  );
  if (Number(found[0].n) > 0) {
    if (!isReplace) {
      await client.query("COMMIT");
      console.log(
        "\n公開側にはもうデータがあるので、引っ越しはしませんでした。\n" +
          "消して引っ越し直すときは npm run setup -- --replace を使ってください。",
      );
      await client.end();
      process.exit(0);
    }
    await client.query(`TRUNCATE ${tables.map((t) => `"${t}"`).join(", ")}`);
  }
  await insert("Post", rows.Post);
  await insert("Category", rows.Category);
  await insert("PostCategory", rows.PostCategory);
  await insert("StoredImage", images);
  if (social) {
    await client.query(
      `INSERT INTO "AppState" ("id", "version", "value") VALUES ('social', $1, $2)`,
      // 番号は今の時刻から始める。引っ越し直しても必ず前より大きくなり、
      // 動いているサーバーが覚えている古い内容と取り違えない
      [Math.floor(Date.now() / 1000), JSON.stringify(social)],
    );
  }
  await client.query("COMMIT");
  console.log("\n引っ越しが終わりました。");
  console.log(`  記事        ${rows.Post.length}件`);
  console.log(`  カテゴリ    ${rows.Category.length}件`);
  console.log(`  画像        ${images.length}枚`);
  console.log(`  AIユーザー  ${social?.users?.length ?? 0}人`);
  await client.end();
} catch (e) {
  await client.query("ROLLBACK").catch(() => {});
  await client.end().catch(() => {});
  stop(
    `データベースに書き込めませんでした: ${e.message}\n` +
      "DATABASE_URL (パスワードとポート 6543) を確かめてください。",
  );
}
