import { defineConfig } from "prisma/config";

// 表は scripts/setup.mjs が作るので、ここでは型の生成 (prisma generate) だけに使う
export default defineConfig({ schema: "prisma/schema.prisma" });
