// 最後に自動投稿を試した結果
export type AutoPostResult = {
  at: string;
  userName: string; // 書いた (書こうとした) 人
  error: string | null; // 失敗した理由。うまくいったら null
};

// 設定画面に出す、自動投稿の様子
export type AutoPostStatus = {
  autoPost: boolean;
  nextPostAt: number;
  last: AutoPostResult | null;
};
