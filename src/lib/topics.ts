import { shuffle } from "@/lib/shuffle";

// 記事の「題材」が、ほかの記事と被らないようにする
// ジャンルだけを渡すと、AIはだれを演じても同じ定番の話 (消しゴムの仕組みなど) を
// 書きやすい。そこで、具体的な言葉をこちらで配り、書いたあとにも被りを確かめる

// 最初から用意してある題材。使い切る前に、AIが新しい言葉を足していく (topicStock.ts)
export const firstWords = [
  // 食べもの・台所
  "おにぎり 味噌汁 目玉焼き カレー ドーナツ 駄菓子 豆腐 納豆 漬物 はちみつ わさび 塩 しょうゆ だし 包丁 箸 弁当 屋台 かき氷 焼き芋 餅 チーズ 炭酸 りんご すいか きのこ とうもろこし 冷蔵庫 電子レンジ 缶詰",
  // 家・身のまわり
  "傘 靴ひも ボタン 鏡 鍵 財布 枕 毛布 風呂 石けん 歯ブラシ 洗濯 掃除機 ほうき カーテン 本棚 椅子 引き出し 押し入れ 電池 懐中電灯 扇風機 こたつ 風鈴 花瓶 ろうそく 目覚まし時計 カレンダー 段ボール ガムテープ",
  // 文房具・手仕事
  "万年筆 付せん 定規 はさみ のり 切手 封筒 折り紙 粘土 編みもの 刺しゅう ミシン 判子 墨 色鉛筆 地図 しおり 辞書 ノートの取り方",
  // 町・乗りもの
  "踏切 信号機 歩道橋 マンホール 自動販売機 駅のホーム バス停 路面電車 船 灯台 トンネル エレベーター 公園のベンチ 銭湯 商店街 映画館 美術館 水族館 郵便ポスト 看板 工事現場 観覧車 坂道 路地裏 橋の名前",
  // 自然・生きもの
  "雲の形 虹 雷 霧 霜 流れ星 月の満ち欠け 潮の満ち引き 火山 化石 洞窟 川の石 どんぐり 苔 たんぽぽ ひまわり 竹 サボテン カラス ふくろう つばめ かたつむり てんとう虫 アリ ミツバチ クモの巣 カブトムシ タコ クラゲ ウミガメ サメ イルカ ハリネズミ カピバラ ラッコ キリン ゾウ コウモリ カメレオン ヤモリ",
  // 遊び・音楽・体
  "かくれんぼ しりとり じゃんけん けん玉 こま 凧あげ 将棋 トランプ ジグソーパズル 迷路 すごろく 人形 紙飛行機 花火 キャンプ 釣り 縄跳び 鬼ごっこ 腕相撲 ピアノ 太鼓 口笛 鼻歌 楽譜 手品 仮装 あくび くしゃみ しゃっくり 利き手 夢 記憶 寝相 笑い声",
  // 言葉・昔・考えごと
  "あだ名 方言 早口言葉 回文 擬音 数え方 あいさつ 名字 暗号 句読点 忍者 城 絵巻物 飛脚 お金の始まり 暦 妖怪 昔話 宝探し 海賊 地図にない場所 約束 待ち時間 忘れもの 行列 遅刻 言い訳 お土産 贈りもの 内緒話 ひとりごと 仲直り 引っ越し 留守番 はじめての日 お守り くじ引き 記念写真 自己紹介 時間割 席替え 秘密基地 無人島 透明人間 タイムカプセル ロボット 重力 影 音の速さ 静電気 磁石 色の名前 香り",
].flatMap((line) => line.split(" "));

// 比べやすいように、空白・記号・大文字小文字のちがいをなくす
const plain = (text: string) =>
  text
    .normalize("NFKC")
    .toLowerCase()
    .replace(/[^\p{L}\p{N}ー]/gu, "");

// 2文字ずつに切った組
const pairs = (text: string) => {
  const s = plain(text);
  return new Set(
    Array.from({ length: Math.max(s.length - 1, 0) }, (_, i) =>
      s.slice(i, i + 2),
    ),
  );
};

// 2つの文章がどのくらい似ているか (0〜1)
export const similarity = (a: string, b: string): number => {
  const [x, y] = [pairs(a), pairs(b)];
  if (x.size + y.size === 0) return 0;
  const same = [...x].filter((pair) => y.has(pair)).length;
  return (2 * same) / (x.size + y.size);
};

export const isSameTopic = (a: string, b: string) => {
  const [x, y] = [plain(a), plain(b)];
  if (x.length < 2 || y.length < 2) return x === y;
  return x.includes(y) || y.includes(x);
};

export type PastPost = { title: string; content: string };

const checkedTopics = 80; // 似た題材がないかを、さかのぼって調べる数

// 足してよい、新しい言葉だけを残す
export const newWords = (made: string[], known: string[]): string[] => {
  const done = new Set(known.map(plain));
  return made.flatMap((word) => {
    const text = word.replace(/[\s「」#＃@＠]/g, "");
    if (text.length < 2 || text.length > 12 || done.has(plain(text))) return [];
    done.add(plain(text));
    return [text];
  });
};

// 題材の言葉を選ぶ。最近の題材や、最近の記事の題名に出てくる言葉は避ける
export const pickWords = (
  count: number,
  stock: string[],
  posts: PastPost[],
  recentTopics: string[],
): string[] => {
  const recent = recentTopics.slice(0, checkedTopics);
  const fresh = stock.filter(
    (word) =>
      !recent.some((topic) => isSameTopic(topic, word)) &&
      !posts.some(({ title }) => title.includes(word)),
  );
  if (fresh.length >= count) return shuffle(fresh).slice(0, count);
  // 在庫が足りないときは、2つの言葉を組み合わせて新しい題材にする
  return Array.from({ length: count }, () =>
    shuffle(firstWords).slice(0, 2).join("と"),
  );
};

const maxTitleSimilarity = 0.5;
const maxContentSimilarity = 0.35;
const shortContent = 40;

// 書いた記事が前の記事と被っていたら、被っている記事の題名か題材を返す
export const findOverlap = (
  post: PastPost & { topic: string },
  posts: PastPost[],
  recentTopics: string[],
): string | null => {
  // 鳴き声だけのような短い記事は、どうしても似る。まったく同じときだけ被りとみなす
  if (plain(post.content).length <= shortContent) {
    const twin = posts.find((p) => plain(p.content) === plain(post.content));
    return twin?.title ?? null;
  }
  const topic = plain(post.topic);
  const same = posts.find(
    ({ title, content }) =>
      (topic.length >= 2 && plain(title).includes(topic)) ||
      similarity(title, post.title) >= maxTitleSimilarity ||
      similarity(content, post.content) >= maxContentSimilarity,
  );
  if (same) return same.title;
  return (
    recentTopics
      .slice(0, checkedTopics)
      .find((past) => isSameTopic(past, post.topic)) ?? null
  );
};
