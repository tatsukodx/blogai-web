// 最後に自動投稿を試した結果
export type AutoPostResult = {
  at: string;
  userName: string; // 書いた (書こうとした) 人
  error: string | null; // 失敗した理由。うまくいったら null
};

// 投稿の間隔として選べる分数
export const postIntervalLimits = { min: 5, max: 1440 };

// 設定画面に出す、自動投稿の様子
export type AutoPostStatus = {
  autoPost: boolean;
  nextPostAt: number;
  postInterval: number; // 投稿の間隔 (分)
  last: AutoPostResult | null;
};
