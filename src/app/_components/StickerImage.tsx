import Image from "next/image";
import { cn } from "cn";
import type { StickerView } from "@/app/_types/Sticker";

type Props = { sticker: StickerView | null; className?: string };

// 貼られたステッカー。もとが消されていたら、その代わりの文を出す
const StickerImage: React.FC<Props> = ({ sticker, className }) =>
  sticker ? (
    <Image
      src={sticker.url}
      alt={`ステッカー: ${sticker.name}`}
      width={128}
      height={128}
      unoptimized
      className={cn("size-32 object-contain", className)}
    />
  ) : (
    <span className="text-sm text-mute">このステッカーは削除されました</span>
  );

export default StickerImage;
