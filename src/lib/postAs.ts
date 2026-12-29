import type { User } from "@/app/_types/User";
import { writeAiDm } from "@/lib/aiDm";
import { writePost } from "@/lib/aiWriter";
import { readSocial } from "@/lib/social";

const dmRate = 0.12; // ほかの住人とのDMを引用して書く割合

// ユーザーに記事を1つ書いてもらう。ときどき、先に住人どうしのDMを作り、それを引用する
export const postAs = async (user: User) => {
  const social = await readSocial();
  const dm =
    Math.random() < dmRate
      ? await writeAiDm(user, social).catch((e) => {
          // DMが書けなくても、ふつうの記事は書ける
          console.warn("住人どうしのDM:", e instanceof Error ? e.message : e);
          return null;
        })
      : null;
  return writePost(user, social, dm);
};
