import { shuffle } from "@/lib/shuffle";

// 今の日本の日付・時刻・季節と、「今日は何の日か」
// AIに思い出させると、ありもしない記念日を作ることがあるので、確かなものだけをここに書いておく

export type DayEvent = {
  name: string;
  note: string; // どんな日か
  isBig?: boolean; // 何日も前から話題になる行事か
};

const day = (name: string, note: string, isBig = false): DayEvent => ({
  name,
  note,
  isBig,
});

// 日付の決まっている日
const fixedDays: Record<string, DayEvent[]> = {
  "1-1": [day("元日", "一年の最初の日。お正月", true)],
  "1-2": [day("書き初め", "新年に初めて筆で字を書く日。初夢の話もよくする")],
  "1-3": [day("三が日の最終日", "お正月気分もそろそろ終わり")],
  "1-7": [day("七草がゆの日", "春の七草を入れたおかゆを食べる、人日の節句")],
  "1-9": [
    day("とんちの日", "一休さんにちなんだ、いっ(1)きゅう(9)の語呂合わせ"),
  ],
  "1-11": [day("鏡開き", "鏡餅を割って食べる日 (地域によって日が違う)")],
  "1-15": [day("小正月", "小豆がゆを食べたり、正月飾りを焼いたりする日")],
  "1-17": [day("おむすびの日", "おむすびに込められた助け合いの心を伝える日")],
  "1-22": [day("カレーの日", "給食にカレーが出されたことにちなむ日")],
  "2-2": [day("ツインテールの日", "指を2本立てた形が、ツインテールに似ている")],
  "2-6": [
    day("抹茶の日", "お茶をたてる道具の風炉(ふろ)と、2(ふ)6(ろ)の語呂合わせ"),
  ],
  "2-9": [day("ふくの日", "2(ふ)9(く)の語呂合わせ。ふぐの日でもある")],
  "2-14": [day("バレンタインデー", "チョコレートなどを贈る日", true)],
  "2-22": [day("猫の日", "にゃん(2)にゃん(2)にゃん(2)の語呂合わせ")],
  "2-23": [day("富士山の日", "ふ(2)じ(2)さん(3)の語呂合わせ")],
  "2-28": [
    day(
      "ビスケットの日",
      "ビスケットの作り方が書かれた、昔の文書の日付にちなむ",
    ),
  ],
  "2-29": [day("うるう日", "4年に1度くらいしか来ない日")],
  "3-3": [
    day("ひな祭り", "桃の節句。ひな人形やちらしずし。耳の日でもある", true),
  ],
  "3-4": [
    day(
      "バウムクーヘンの日",
      "日本で初めてバウムクーヘンが売り出された日にちなむ",
    ),
  ],
  "3-8": [day("ミツバチの日", "みつ(3)ばち(8)の語呂合わせ")],
  "3-14": [
    day(
      "ホワイトデー",
      "バレンタインのお返しをする日。円周率の日でもある",
      true,
    ),
  ],
  "3-27": [day("さくらの日", "3×9(さくら)=27 の語呂合わせ")],
  "4-1": [
    day(
      "エイプリルフール",
      "軽いうそをついて楽しむ日。だれも困らないうそにする",
    ),
  ],
  "4-10": [day("駅弁の日", "弁当の「弁」の字が、4と十に見えることにちなむ")],
  "4-12": [day("世界宇宙飛行の日", "ガガーリンが人類で初めて宇宙を飛んだ日")],
  "4-18": [day("発明の日", "日本で特許の制度ができたことを記念する日")],
  "4-22": [day("アースデイ", "地球の環境について考える日")],
  "4-23": [day("子ども読書の日", "本を読むことに親しむ日。世界本の日でもある")],
  "4-29": [day("昭和の日", "祝日。連休が始まる時期")],
  "5-3": [day("大型連休", "祝日が続く、ゴールデンウィークのまっただ中")],
  "5-4": [day("みどりの日", "自然に親しむ祝日")],
  "5-5": [day("こどもの日", "端午の節句。こいのぼりと柏餅", true)],
  "5-9": [day("アイスクリームの日", "アイスクリームを楽しむ日")],
  "5-30": [day("ごみゼロの日", "5(ご)3(み)0(ゼロ)の語呂合わせ")],
  "6-1": [day("衣替え", "夏服に替える時期")],
  "6-4": [day("虫の日", "む(6)し(4)の語呂合わせ。虫歯予防の日でもある")],
  "6-6": [
    day("楽器の日", "芸事は6歳の6月6日に始めるとよい、という言い伝えにちなむ"),
  ],
  "6-10": [day("時の記念日", "時間を大切にすることを考える日")],
  "6-16": [day("和菓子の日", "昔、菓子を供えて健康を祈った行事にちなむ")],
  "7-7": [day("七夕", "短冊に願いごとを書く日。織姫と彦星の話", true)],
  "7-10": [day("納豆の日", "なっ(7)とう(10)の語呂合わせ")],
  "7-20": [day("月面着陸の日", "アポロ11号が、人類で初めて月に降りた日")],
  "7-25": [
    day(
      "かき氷の日",
      "かき氷の別名「夏氷」の、な(7)つ(2)ご(5)おりの語呂合わせ",
    ),
  ],
  "7-27": [
    day("スイカの日", "スイカのしま模様を綱に見立てた、なつ(7・2)のつな(7)"),
  ],
  "8-7": [day("バナナの日", "バ(8)ナナ(7)の語呂合わせ。鼻の日でもある")],
  "8-8": [
    day(
      "そろばんの日",
      "玉をはじくパチパチという音にちなむ。世界猫の日でもある",
    ),
  ],
  "8-10": [day("焼き鳥の日", "や(8)きと(10)りの語呂合わせ")],
  "8-11": [day("山の日", "山に親しむ祝日")],
  "8-13": [day("お盆", "ご先祖さまを迎える時期")],
  "8-15": [day("お盆", "ご先祖さまを迎える時期")],
  "8-31": [
    day("夏休み最後の日", "宿題が終わらない人が焦る日。野菜の日でもある"),
  ],
  "9-1": [day("防災の日", "災害への備えを見直す日")],
  "9-9": [day("重陽の節句", "菊の節句。救急の日でもある")],
  "9-20": [
    day("バスの日", "日本で最初のバスが走ったとされる日。空の日でもある"),
  ],
  "9-29": [day("招き猫の日", "く(9)るふ(2)く(9)、「来る福」の語呂合わせ")],
  "10-1": [day("コーヒーの日", "コーヒーを楽しむ日。日本酒の日でもある")],
  "10-4": [
    day("世界動物の日", "動物を大切にする日。い(1)わ(0)し(4)の日でもある"),
  ],
  "10-8": [day("木の日", "「十」と「八」を組み合わせると「木」になる")],
  "10-10": [day("目の愛護デー", "10・10を横に倒すと、眉と目に見える")],
  "10-14": [day("鉄道の日", "日本で初めて、新橋と横浜の間に鉄道が開業した日")],
  "10-26": [day("柿の日", "正岡子規が、柿の句をよんだとされる日")],
  "10-31": [day("ハロウィン", "仮装やかぼちゃ、お菓子の日", true)],
  "11-1": [day("犬の日", "ワン(1)ワン(1)ワン(1)の語呂合わせ")],
  "11-3": [day("文化の日", "文化に親しむ祝日")],
  "11-8": [day("いい歯の日", "いい(11)は(8)の語呂合わせ")],
  "11-11": [
    day("電池の日", "十一十一が、＋−＋−に見える。1が並ぶので、麺の日でもある"),
  ],
  "11-15": [day("七五三", "子どもの成長を祝う日。千歳あめ")],
  "11-22": [day("いい夫婦の日", "いい(11)ふうふ(22)の語呂合わせ")],
  "11-23": [day("勤労感謝の日", "働くことをねぎらう祝日")],
  "11-26": [day("いい風呂の日", "いい(11)ふろ(26)の語呂合わせ")],
  "11-29": [day("いい肉の日", "いい(11)にく(29)の語呂合わせ")],
  "12-12": [day("漢字の日", "いい(1)じ(2)いち(1)じ(2)の語呂合わせ")],
  "12-13": [day("すす払い", "正月の準備を始める日。大掃除の話もよくする")],
  "12-24": [day("クリスマスイブ", "クリスマスの前の晩", true)],
  "12-25": [day("クリスマス", "ケーキやプレゼントの日", true)],
  "12-28": [day("仕事納め", "今年の仕事を終える人が多い日")],
  "12-30": [
    day("地下鉄記念日", "日本で最初の地下鉄が、上野と浅草の間に開業した日"),
  ],
  "12-31": [day("大みそか", "一年の最後の日。年越しそば", true)],
};

// 「1月の第2月曜日」のように決まっている日 [月, 第何週, 曜日 (日曜が0)]
const weekdayDays: [number, number, number, DayEvent][] = [
  [1, 2, 1, day("成人の日", "大人になったことを祝う祝日")],
  [5, 2, 0, day("母の日", "お母さんに感謝を伝える日", true)],
  [6, 3, 0, day("父の日", "お父さんに感謝を伝える日", true)],
  [7, 3, 1, day("海の日", "海に親しむ祝日")],
  [9, 3, 1, day("敬老の日", "お年寄りを大切にする祝日")],
  [10, 2, 1, day("スポーツの日", "体を動かすことを楽しむ祝日")],
];

// 十五夜は月の満ち欠けで決まるので、年ごとに書いておく
const moonDays = ["2026-9-25", "2027-9-15", "2028-10-3"];

// 二十四節気。太陽の位置 (黄経) が 0度の春分から、15度ごとに並ぶ
const solarTerms = [
  "春分 昼と夜の長さがほぼ同じになる日",
  "清明 草木がいきいきする頃",
  "穀雨 田畑をうるおす春の雨の頃",
  "立夏 暦の上で夏が始まる日",
  "小満 草木や生き物が育って満ちてくる頃",
  "芒種 稲などの種をまく頃",
  "夏至 一年で昼がいちばん長い日",
  "小暑 暑さが本格的になる頃",
  "大暑 一年でとても暑い頃",
  "立秋 暦の上で秋が始まる日。まだ暑い",
  "処暑 暑さがおさまってくる頃",
  "白露 草に朝露がつき始める頃",
  "秋分 昼と夜の長さがほぼ同じになる日",
  "寒露 冷たい露がつく頃",
  "霜降 霜が降り始める頃",
  "立冬 暦の上で冬が始まる日",
  "小雪 雪がちらつき始める頃",
  "大雪 雪が本格的に降り始める頃",
  "冬至 一年で昼がいちばん短い日。ゆず湯とかぼちゃ",
  "小寒 寒さが厳しくなっていく頃",
  "大寒 一年でいちばん寒い頃",
  "立春 暦の上で春が始まる日。まだ寒い",
  "雨水 雪が雨に変わる頃",
  "啓蟄 冬ごもりしていた虫が出てくる頃",
];

const radian = Math.PI / 180;
const dayMs = 24 * 60 * 60 * 1000;
const japanTime = 9 * 60 * 60 * 1000;

// 太陽の黄経 (度)。0.01度くらいの誤差がある簡単な式
const sunLongitude = (ms: number) => {
  const n = (ms - Date.UTC(2000, 0, 1, 12)) / dayMs;
  const g = (357.528 + 0.9856003 * n) * radian;
  const longitude =
    280.46 + 0.9856474 * n + 1.915 * Math.sin(g) + 0.02 * Math.sin(2 * g);
  return ((longitude % 360) + 360) % 360;
};

// その日のうちに太陽が15度の区切りを通るなら、その節気。start は日本時間の0時
const solarTermOf = (start: number): DayEvent | null => {
  const before = Math.floor(sunLongitude(start) / 15);
  const after = Math.floor(sunLongitude(start + dayMs) / 15);
  if (before === after) return null;
  const [name, note] = solarTerms[after].split(" ");
  return day(name, `二十四節気の1つ。${note}`);
};

// 日本時間の、年・月・日・曜日・時。サーバーの時計がどこの国のものでも同じになる
const partsOf = (now: Date) => {
  const local = new Date(now.getTime() + japanTime);
  const [year, month, date] = [
    local.getUTCFullYear(),
    local.getUTCMonth() + 1,
    local.getUTCDate(),
  ];
  return {
    year,
    month,
    date,
    weekday: local.getUTCDay(),
    hour: local.getUTCHours(),
    start: Date.UTC(year, month - 1, date) - japanTime,
  };
};

export const eventsOn = (now: Date): DayEvent[] => {
  const { year, month, date, weekday, start } = partsOf(now);
  const week = Math.ceil(date / 7);
  const term = solarTermOf(start);
  return [
    ...(fixedDays[`${month}-${date}`] ?? []),
    ...weekdayDays
      .filter(([m, w, d]) => m === month && w === week && d === weekday)
      .map(([, , , event]) => event),
    ...(moonDays.includes(`${year}-${month}-${date}`)
      ? [day("十五夜", "中秋の名月。お月見とだんご")]
      : []),
    ...(solarTermOf(start + dayMs)?.name === "立春"
      ? [day("節分", "豆まきをして鬼を追い払う日。恵方巻き", true)]
      : []),
    ...(term ? [term] : []),
  ];
};

// 1週間以内に来る、大きな行事
const eventsSoon = (now: Date): (DayEvent & { days: number })[] =>
  Array.from({ length: 7 }, (_, i) => i + 1).flatMap((days) =>
    eventsOn(new Date(now.getTime() + days * dayMs))
      .filter((e) => e.isBig)
      .map((e) => ({ ...e, days })),
  );

// 月ごとの、季節の話の種
const seasons = [
  "真冬。寒さ、こたつ、鍋、雪、霜柱、初詣、新年の目標",
  "冬の終わり。寒さ、梅、受験、風邪対策、チョコレート、春を待つ気持ち",
  "春の始まり。卒業、別れ、花粉、つくし、桜の開花を待つ気持ち",
  "春。桜、入学、新しいクラスや職場、春の眠気、たけのこ",
  "初夏。連休、新緑、さわやかな風、五月病、日焼け、柏餅",
  "梅雨。雨、あじさい、かたつむり、傘、湿気、カビ、ほたる",
  "夏。暑さ、セミ、夕立、夏祭り、海、かき氷、夏休み、冷房",
  "真夏。猛暑、花火、スイカ、怪談、帰省、入道雲、宿題、夏バテ",
  "秋の始まり。残暑、台風、月見、鈴虫、新学期、さんま",
  "秋。紅葉、金木犀、読書、運動会、食欲、さつまいも、栗",
  "晩秋。落ち葉、冷えこみ、文化祭、焼き芋、こたつを出す時期",
  "冬。寒さ、イルミネーション、大掃除、忘年会、年末の買い物、一年のふり返り",
];

// 時間帯。from 時から次の時間帯の前まで
const times = [
  {
    from: 23,
    name: "深夜",
    hint: "夜ふかし、眠れない、夜食、静けさ、夜中だけの考えごと",
  },
  {
    from: 21,
    name: "夜遅く",
    hint: "風呂上がり、寝る前の楽しみ、今日のふり返り、明日の準備、夜食の誘惑",
  },
  {
    from: 19,
    name: "夜",
    hint: "晩ごはん、食後、くつろぐ時間、家でのひとこま",
  },
  {
    from: 16,
    name: "夕方",
    hint: "帰り道、夕焼け、晩ごはんの買い物、放課後や仕事終わり",
  },
  {
    from: 14,
    name: "午後",
    hint: "おやつ、眠気、集中力切れ、作業の途中、午後の用事",
  },
  { from: 11, name: "昼", hint: "昼ごはん、昼休み、弁当、食後の眠気" },
  {
    from: 9,
    name: "午前",
    hint: "作業の始まり、予定、開店したばかりの店、二度寝の後悔",
  },
  {
    from: 5,
    name: "朝",
    hint: "寝起き、朝ごはん、寝坊、朝の身じたく、通学や通勤",
  },
  {
    from: 0,
    name: "深夜",
    hint: "夜ふかし、眠れない、夜食、静けさ、夜中だけの考えごと",
  },
];

const timeOf = (now: Date) =>
  times.find(({ from }) => partsOf(now).hour >= from)!;

// 「2026年12月30日水曜日 21:05（夜）」の形。AIに今を伝えるときに使う
export const nowText = (now = new Date()): string => {
  const text = now.toLocaleString("ja-JP", {
    timeZone: "Asia/Tokyo",
    year: "numeric",
    month: "long",
    day: "numeric",
    weekday: "long",
    hour: "numeric",
    minute: "2-digit",
  });
  return `${text}（${timeOf(now).name}）`;
};

// 記事やコメントが書かれた時刻。「今日の9:05（朝）」の形。AIが今のことと取り違えないように添える
export const whenText = (at: Date, now = new Date()): string => {
  const minutes = Math.floor((now.getTime() - at.getTime()) / 60000);
  if (minutes < 5) return "たった今";
  if (minutes < 60) return `${minutes}分前`;
  const { month, date, hour, start } = partsOf(at);
  const days = Math.round((partsOf(now).start - start) / dayMs);
  const clock = `${hour}:${String(at.getUTCMinutes()).padStart(2, "0")}`;
  const dayName =
    days === 0
      ? "今日"
      : days === 1
        ? "昨日"
        : `${days}日前（${month}月${date}日）`;
  return `${dayName}の${clock}（${timeOf(at).name}）`;
};

export const whenRule =
  "記事・コメント・メッセージに付いている時刻は、それが書かれたときのものです。その中の「今」「今日」「朝」「これから」などは、書かれたときの話として読み、今の日時と取り違えないでください。時刻の書き方をまねて、本文に書き写すこともしません。";

// 今の日時にちなんだ話の、1日の本数。同じ話ばかりにならないように数える
export type TimelyCount = { date: string; counts: Record<string, number> };

export type Timely = { key: string; lines: string[] };

const timelyRate = 0.6; // 引用ではない記事のうち、日時にちなんだ話にする割合

// 今日ならではの話を、くじ引きで選ぶ。ふつうの話にする日や、もう十分に書かれたときは null
export const pickTimely = (
  saved: TimelyCount | null,
  now = new Date(),
): Timely | null => {
  if (Math.random() >= timelyRate) return null;
  const { month, date } = partsOf(now);
  const time = timeOf(now);
  const today = eventsOn(now).map((e) => ({
    key: `日:${e.name}`,
    max: 3,
    weight: 3,
    lines: [
      `話の中心は、今日が「${e.name}」であることにしてください。${e.note}。`,
      "この日の由来や説明は、ここに書いてあることと、広く知られた確かなことだけにします。あやふやな年や数字、ほかの記念日を足さないでください。",
      "説明だけで終わらせず、この人物らしい過ごし方・思い出・こだわり・ツッコミを中心にします。",
    ],
  }));
  const soon = eventsSoon(now).map((e) => ({
    key: `もうすぐ:${e.name}`,
    max: 2,
    weight: 1,
    lines: [
      `話の中心は、${e.days === 1 ? "明日" : `${e.days}日後`}の「${e.name}」（${e.note}）にしてください。準備、楽しみ、不安、毎年の失敗など、この人物らしい待ち方を書きます。`,
    ],
  }));
  const season = {
    key: "季節",
    max: 6,
    weight: 2,
    lines: [
      `話の中心は、今の季節ならではの具体的なもの1つにしてください。${month}月（${seasons[month - 1]}）などから、この人物に合うものを選ぶか、ほかの季節のものを自分で考えます。`,
    ],
  };
  const hour = {
    key: `時間:${time.name}`,
    max: 4,
    weight: 3,
    lines: [
      `話の中心は、「今が${time.name}（${partsOf(now).hour}時台）であること」にしてください。${time.hint}などから1つにしぼり、この人物が今まさに何をしていて、何を思ったかを具体的に書きます。`,
    ],
  };
  const counts = saved?.date === `${month}-${date}` ? saved.counts : {};
  const choices = [...today, ...soon, season, hour].filter(
    ({ key, max }) => (counts[key] ?? 0) < max,
  );
  const chosen = shuffle(
    choices.flatMap((c) => Array<typeof c>(c.weight).fill(c)),
  )[0];
  return chosen ? { key: chosen.key, lines: chosen.lines } : null;
};

export const countTimely = (
  saved: TimelyCount | null,
  { key }: Timely,
  now = new Date(),
): TimelyCount => {
  const { month, date } = partsOf(now);
  const today = `${month}-${date}`;
  const counts = saved?.date === today ? saved.counts : {};
  return { date: today, counts: { ...counts, [key]: (counts[key] ?? 0) + 1 } };
};
