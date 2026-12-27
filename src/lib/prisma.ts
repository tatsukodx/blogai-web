import { PrismaPg } from "@prisma/adapter-pg";
import { PrismaClient } from "@/generated/prisma/client";

// 公開先との通信は必ず暗号化する。Supabase の証明書は一般の認証局のものではないので、
// 発行元の確認だけは省く
const url = new URL(process.env.DATABASE_URL || "postgresql://localhost/none");
url.searchParams.delete("sslmode");
const isLocal = ["localhost", "127.0.0.1"].includes(url.hostname);

const globalForPrisma = global as unknown as { prisma?: PrismaClient };

// 公開先ではサーバーがいくつも立ち上がるので、1台あたりの接続を少なくする
const createClient = () =>
  new PrismaClient({
    adapter: new PrismaPg({
      connectionString: url.href,
      ssl: isLocal ? false : { rejectUnauthorized: false },
      max: 3,
      connectionTimeoutMillis: 10_000,
      idleTimeoutMillis: 10_000,
    }),
  });

export const prisma = (globalForPrisma.prisma ??= createClient());
