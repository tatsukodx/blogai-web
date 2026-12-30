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
  const body = JSON.stringify({
    systemInstruction: { parts: [{ text: instruction }] },
    contents: [
      {
        role: "user",
        parts: [
          ...images.map(({ data, type }) => ({
            inlineData: { mimeType: type, data: data.toString("base64") },
          })),
          { text: input },
        ],
      },
    ],
    generationConfig: {
      responseMimeType: "application/json",
      responseSchema: schema,
      // 画像は細かく見る (1枚あたり約1120トークン)
      ...(images.length > 0 && { mediaResolution: "MEDIA_RESOLUTION_HIGH" }),
    },
  });

  const hasImages = images.length > 0;
  const [first, ...others] = hasImages ? imageModels : models;
  const timeout = hasImages ? 40_000 : 30_000; // この時間 (ミリ秒) で打ち切る
  let response = await callModel(first, apiKey, body, timeout);
  for (const model of others) {
    // 429: 回数の上限 / 404: モデルが無い / 500番台: 混雑や障害
    const { status } = response;
    if (status !== 429 && status !== 404 && status < 500) break;
    console.warn(`Gemini ${status} のため ${model} に切り替えます`);
    response = await callModel(model, apiKey, body, timeout);
  }

  if (!response.ok) {
    const detail = await response.text();
    console.error("Gemini API:", response.status, detail);
    if (response.status === 429) {
      // 1日の分を使い切ったのか、1分あたりの分だけかは、返事の中の名前で分かる
      throw new GeminiError(
        /PerDay/i.test(detail)
          ? "Geminiの今日の無料分を使い切りました。日本時間の夕方（16〜17時）に戻ります"
          : "AIの利用回数の上限に達しました。時間をおいて試してください",
        429,
      );
    }
    if (response.status === 503 || response.status === 504) {
      throw new GeminiError(
        "AIが混み合っています。少し待ってから試してください",
        503,
      );
    }
    throw new GeminiError(
      `AIから返事をもらえませんでした (${response.status})`,
      502,
    );
  }

  const data = (await response.json()) as GeminiResponse;
  const text = (data.candidates?.[0]?.content?.parts ?? [])
    .filter((part) => !part.thought)
    .map((part) => part.text ?? "")
    .join("");
  try {
    return JSON.parse(text);
  } catch {
    throw new GeminiError("AIの返事を読み取れませんでした", 502);
  }
};
