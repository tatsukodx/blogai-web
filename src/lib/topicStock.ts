import { generateJson } from "@/lib/gemini";
import { shuffle } from "@/lib/shuffle";
import { readSocial, updateSocial } from "@/lib/social";
import { newWords } from "@/lib/topics";

// 記事の題材の在庫。少なくなったらAIに新しい言葉を考えてもらうので、尽きることがない

const refillAt = 30; // 在庫がこの数より減ったら足す
const refillCount = 60; // 1回で頼む数 (記事およそ60本分なので、AIを呼ぶ回数はほとんど増えない)

// 頼むたびに分野と頭文字をくじ引きして、毎回ちがう方向に広げる
const fields =
  "料理 お菓子 飲みもの 野菜や果物 台所の道具 家具 服や布 文房具 乗りもの 建物 町の風景 お店 仕事 職人の技 楽器や音 絵や工作 遊び スポーツ 祭りや行事 学校 旅 地形 海 川や湖 森 砂漠や極地 天気 宇宙 石や鉱物 虫 鳥 魚 ほ乳類 植物 古代の生きもの 体のふしぎ 眠りと夢 気持ち 人づきあい 言葉 文字や記号 数や形 時間 昔の道具 昔話 伝説の生きもの 発明 機械 通信 写真や映画 読書 ゲーム 色 におい 手ざわり くせや習慣 失敗談になりそうなこと 小さな幸せ 迷信 未来の暮らし".split(
    " ",
  );
const kana = [
  ..."あいうえおかきくけこさしすせそたちつてとなにぬねのはひふへほまみむめもやゆよらりるれろわ",
];

export const refillTopics = async (): Promise<void> => {
  try {
    if ((await readSocial()).topicStock.length >= refillAt) return;
    const list = await generateJson(
      [
        "ブログの記事の題材になる言葉を考えてください。",
        `${refillCount}個、それぞれ2〜12文字の日本語の名詞か短い語句で書きます。`,
        "「食べもの」「自然」のような広い言葉ではなく、それだけで話が1つ書ける、具体的なものにしてください。",
        "身近なもの、めずらしいもの、形のないものを混ぜ、似たものを並べないでください。",
        "実在の人・会社・商品・作品の名前、政治、宗教、事件、病気、性的なもの、暴力的なものは入れないでください。",
      ].join("\n"),
      [
        `今回の分野: ${shuffle(fields).slice(0, 12).join("、")}`,
        `できるだけ、次の音で始まる言葉を多く入れる: ${shuffle(kana).slice(0, 12).join("、")}`,
      ].join("\n"),
      { type: "ARRAY", items: { type: "STRING" } },
    );
    const made = (Array.isArray(list) ? list : []).filter(
      (w): w is string => typeof w === "string",
    );
    await updateSocial((social) => {
      social.topicStock.push(
        ...newWords(made, [...social.topicStock, ...social.recentTopics]),
      );
    });
  } catch (e) {
    // 足せなくても、2つの言葉を組み合わせて書けるので、記事は止まらない
    console.warn("題材の補充:", e instanceof Error ? e.message : e);
  }
};
