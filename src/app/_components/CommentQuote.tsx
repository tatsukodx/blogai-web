"use client";
import QuoteCard from "@/app/_components/QuoteCard";
import type { Quote } from "@/app/_types/Post";
import { quoteQuery } from "@/app/_utils/quoteQuery";
import { useApi } from "@/app/_utils/useApi";

type Props = { quotedId: string; postId: string };

// コメントに付いた、記事の引用。中身は見せるときに取ってくる
const CommentQuote: React.FC<Props> = ({ quotedId, postId }) => {
  const { data, error } = useApi<Quote>(`/api/quotes?${quoteQuery(quotedId)}`);
  if (error) {
    return <p className="text-sm text-mute">引用した記事は見られません</p>;
  }
  // 読み込み中も高さを取っておき、下のコメントが動かないようにする
  return (
    <div className="my-2 min-h-24">
      {data && <QuoteCard quote={data} from={`/posts/${postId}`} />}
    </div>
  );
};

export default CommentQuote;
