import { prisma } from "@/lib/prisma";

// 回数を1つ増やして、増やしたあとの回数を返す。期限が過ぎていれば1から数え直す
export const countUp = async (id: string, minutes: number): Promise<number> => {
  const rows = await prisma.$queryRaw<{ count: number }[]>`
    INSERT INTO "Counter" ("id", "count", "expiresAt")
    VALUES (${id}, 1, (now() AT TIME ZONE 'utc') + ${minutes} * interval '1 minute')
    ON CONFLICT ("id") DO UPDATE SET
      "count" = CASE WHEN "Counter"."expiresAt" < (now() AT TIME ZONE 'utc') THEN 1
                     ELSE "Counter"."count" + 1 END,
      "expiresAt" = CASE WHEN "Counter"."expiresAt" < (now() AT TIME ZONE 'utc') THEN excluded."expiresAt"
                         ELSE "Counter"."expiresAt" END
    RETURNING "count"`;
  return rows[0].count;
};

export const readCount = async (id: string): Promise<number> => {
  const row = await prisma.counter.findUnique({ where: { id } });
  return row && row.expiresAt > new Date() ? row.count : 0;
};

export const removeOldCounters = () =>
  prisma.counter.deleteMany({ where: { expiresAt: { lt: new Date() } } });

// 日本時間の今日の日付 (公開先のサーバーの時計は日本時間ではない)
export const todayInJapan = () =>
  new Date().toLocaleDateString("sv-SE", { timeZone: "Asia/Tokyo" });
