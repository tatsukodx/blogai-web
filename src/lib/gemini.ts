import { countUp, todayInJapan } from "@/lib/counter";

// Gemini API を呼び出す。APIキーを隠すため、サーバー側だけで使う

// 上から順に試す。混雑や時間切れのときは次のモデルに切り替える
// 短い文章を書くだけなので、返事の速い軽量モデルを先にしている
const models = [
  "gemini-3.5-flash-lite",
  "gemini-3.1-flash-lite",
  "gemini-3.6-flash",
  "gemini-3.8-flash",
];

// 画像を見るときは、時間がかかっても見る力の高いモデルを先にする
const imageModels = [
  "gemini-3.8-flash",
  "gemini-3.6-flash",
  "gemini-3.5-flash-lite",
  "gemini-3.1-flash-lite",
];

// Gemini の無料分を使い切ったときの予備。同じキーで使えて、無料の回数が別に数えられる
const spareModels = ["gemma-4-31b-it", "gemma-4-26b-a4b-it"];
const spareTimeout = 90_000; // 1回の返事を待つ時間 (ミリ秒)。書くのがゆっくりなので長めにする
const spareTime = 150_000; // 待ち直しもふくめて、予備に使う時間 (ミリ秒)

// 1日の分を使い切ったモデルを、いつまで試さずに飛ばすか
const restUntil = new Map<string, number>();
const restTime = 10 * 60 * 1000; // 10分

// 1日の分を使い切ったのか、1分あたりの分だけかは、返事の中の名前で分かる
const restIfUsedUp = (model: string, status: number, detail: string) => {
  if (status === 429 && /PerDay/i.test(detail)) {
    restUntil.set(model, Date.now() + restTime);
  }
};

export class GeminiError extends Error {
  constructor(
    message: string,
    readonly status: number,
  ) {
    super(message);
  }
}

// Gemini のレスポンスのうち、使う部分だけの型
type GeminiResponse = {
  candidates?: {
    content?: { parts?: { text?: string; thought?: boolean }[] };
  }[];
};

const callModel = async (
  model: string,
  apiKey: string,
  body: string,
  timeout: number,
) => {
  try {
    return await fetch(
      `https://generativelanguage.googleapis.com/v1beta/models/${model}:generateContent`,
      {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          "x-goog-api-key": apiKey,
        },
        body,
        signal: AbortSignal.timeout(timeout),
      },
    );
  } catch (e) {
    // 時間切れや通信エラーも「使えなかった」という返事 (504) として扱う
    console.warn(`${model}:`, e instanceof Error ? e.message : e);
    return new Response(null, { status: 504 });
  }
};

// 予備の Gemma が書いた返事の記録。使い終わった返事は、自動で忘れる
const gemmaReplies = new WeakSet<object>();

// generateJson の返事が、予備の Gemma の書いたものなら { byGemma: true }
// 記事やコメントにそのまま付けて、画面で見分けられるようにする
export const gemmaMark = (reply: unknown): { byGemma?: true } =>
  typeof reply === "object" && reply !== null && gemmaReplies.has(reply)
    ? { byGemma: true }
    : {};

// 返事の文章から JSON を取り出す
const readJson = (data: GeminiResponse): unknown => {
  const text = (data.candidates?.[0]?.content?.parts ?? [])
    .filter((part) => !part.thought)
    .map((part) => part.text ?? "")
    .join("");
  // 予備のモデルは ```json と ``` で囲んで返すことがある
  const json = text.trim().replace(/^```(?:json)?\s*|\s*```$/g, "");
  try {
    return JSON.parse(json);
  } catch {
    throw new GeminiError("AIの返事を読み取れませんでした", 502);
  }
};

// instruction: AIへの指示 / input: 材料になる文章 / schema: 返してほしいJSONの形
// images: 見てほしい画像 (省略できる)
export const generateJson = async (
  instruction: string,
  input: string,
  schema: object,
  images: { data: Buffer; type: string }[] = [],
): Promise<unknown> => {
  const apiKey = process.env.GEMINI_API_KEY;
  if (!apiKey) {
    throw new GeminiError(
      "GEMINI_API_KEY が 環境変数に設定されていません",
      500,
    );
  }
  // 止まらなくなったときや、使われすぎたときのための、1日の回数の上限
  const limit = Number(process.env.AI_DAILY_LIMIT) || 2000;
  if ((await countUp(`ai:${todayInJapan()}`, 24 * 60)) > limit) {
    throw new GeminiError(
      `今日のAIはもうお休みです（1日${limit}回まで）。夜0時に戻ります`,
      429,
    );
  }
  const hasImages = images.length > 0;
  const contents = [
    {
      role: "user",
      parts: [
        ...images.map(({ data, type }) => ({
          inlineData: { mimeType: type, data: data.toString("base64") },
        })),
        { text: input },
      ],
    },
  ];
  const jsonConfig = {
    responseMimeType: "application/json",
    responseSchema: schema,
  };
  const body = JSON.stringify({
    systemInstruction: { parts: [{ text: instruction }] },
    contents,
    generationConfig: {
      ...jsonConfig,
      // 画像は細かく見る (1枚あたり約1120トークン)
      ...(hasImages && { mediaResolution: "MEDIA_RESOLUTION_HIGH" }),
    },
  });
  // 予備のモデルは形を守るのが苦手なので、指示の文章でも形を伝える
  const spareBody = (config: object) =>
    JSON.stringify({
      systemInstruction: {
        parts: [
          {
            text: `${instruction}\n\n返事は、次の形に合う JSON だけを書いてください。\n${JSON.stringify(schema)}`,
          },
        ],
      },
      contents,
      generationConfig: {
        ...config,
        thinkingConfig: { thinkingLevel: "minimal" },
      },
    });

  const askSpare = async (model: string, limit: number) => {
    const response = await callModel(
      model,
      apiKey,
      spareBody(jsonConfig),
      limit,
    );
    if (response.status !== 400) return response;
    // 形の指定が使えないと断られたら、文章での指示だけにして、もう一度聞く
    console.warn(`${model}:`, (await response.text()).slice(0, 300));
    return callModel(model, apiKey, spareBody({}), limit);
  };

  // 全部のモデルが休み中だったときのための、最初の値
  let status = 429;
  let detail = "PerDay";
  const isResting = (model: string) => (restUntil.get(model) ?? 0) > Date.now();
  const noteFailure = async (model: string, response: Response) => {
    status = response.status;
    detail = await response.text();
    console.warn(`${model}:`, status, detail.slice(0, 300));
    restIfUsedUp(model, status, detail);
    // 429: 回数の上限 / 404: モデルが無い / 500番台: 混雑や障害 なら、ほかで試す意味がある
    return status === 429 || status === 404 || status >= 500;
  };

  const timeout = hasImages ? 40_000 : 30_000; // この時間 (ミリ秒) で打ち切る
  let canUseSpare = true;
  for (const model of hasImages ? imageModels : models) {
    if (isResting(model)) continue;
    const response = await callModel(model, apiKey, body, timeout);
    if (response.ok) {
      return readJson((await response.json()) as GeminiResponse);
    }
    canUseSpare = await noteFailure(model, response);
    if (!canUseSpare) break;
  }

  // 予備は、1分間に読める量が少なく、混雑もしやすい。だめなら少し待って、また頼む
  const deadline = Date.now() + spareTime;
  while (canUseSpare) {
    for (const model of spareModels) {
      const left = deadline - Date.now();
      if (isResting(model) || left < 5000) continue;
      const response = await askSpare(model, Math.min(left, spareTimeout));
      if (response.ok) {
        const reply = readJson((await response.json()) as GeminiResponse);
        console.info(`予備の ${model} が返事をしました`);
        if (typeof reply === "object" && reply !== null) {
          gemmaReplies.add(reply);
        }
        return reply;
      }
      await noteFailure(model, response);
    }
    // 何秒待てばいいかは、返事に書いてあることが多い
    const told = Number(/"retryDelay":\s*"([\d.]+)s"/.exec(detail)?.[1]);
    const pause = status === 429 ? (told || 15) * 1000 + 500 : 4000;
    if (spareModels.every(isResting)) break;
    if (Date.now() + pause + 10_000 > deadline) break;
    await new Promise((resolve) => setTimeout(resolve, pause));
  }

  if (status === 429) {
    throw new GeminiError(
      /PerDay/i.test(detail)
        ? "Geminiの今日の無料分を使い切りました。日本時間の夕方（16〜17時ごろ）に戻ります"
        : "AIの利用回数の上限に達しました。時間をおいて試してください",
      429,
    );
  }
  if (status === 504) {
    throw new GeminiError(
      "AIの返事が時間内に終わりませんでした。もう一度試してください",
      503,
    );
  }
  if (status === 500 || status === 503) {
    throw new GeminiError(
      "AIが混み合っています。少し待ってから試してください",
      503,
    );
  }
  throw new GeminiError(`AIから返事をもらえませんでした (${status})`, 502);
};

const maxChecks = 3000; // 読み直しを頼む、1日の回数の上限

// 書いたものの読み直しを頼む。おまけの仕事なので、待ち直しはせず、だめならすぐにあきらめる
// 無料の回数が多い予備の Gemma を先に使い、記事やコメントを書くための回数を減らさない
// isWaiting が true なら、人間を待たせないように、返事の速いモデルだけを使う
export const checkJson = async (
  instruction: string,
  input: string,
  schema: object,
  isWaiting: boolean,
): Promise<unknown> => {
  const apiKey = process.env.GEMINI_API_KEY;
  if (!apiKey) throw new GeminiError("GEMINI_API_KEY がありません", 500);
  if ((await countUp(`check:${todayInJapan()}`, 24 * 60)) > maxChecks) {
    throw new GeminiError("今日の読み直しは、もうお休みです", 429);
  }
  const order = isWaiting
    ? [...models.slice(0, 2), spareModels[1]]
    : [...spareModels, models[0]];
  const body = (isSpare: boolean) =>
    JSON.stringify({
      systemInstruction: {
        parts: [
          {
            text: `${instruction}\n\n返事は、次の形に合う JSON だけを書いてください。\n${JSON.stringify(schema)}`,
          },
        ],
      },
      contents: [{ role: "user", parts: [{ text: input }] }],
      generationConfig: {
        responseMimeType: "application/json",
        responseSchema: schema,
        ...(isSpare && { thinkingConfig: { thinkingLevel: "minimal" } }),
      },
    });
  for (const model of order) {
    if ((restUntil.get(model) ?? 0) > Date.now()) continue;
    const response = await callModel(
      model,
      apiKey,
      body(spareModels.includes(model)),
      isWaiting ? 12_000 : 40_000,
    );
    if (response.ok) {
      return readJson((await response.json()) as GeminiResponse);
    }
    restIfUsedUp(model, response.status, await response.text());
  }
  throw new GeminiError("読み直しを頼めませんでした", 503);
};
