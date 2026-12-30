import Image from "next/image";
import { cn } from "cn";
import Avatar from "@/app/_components/Avatar";
import StickerImage from "@/app/_components/StickerImage";
import type { PostDm } from "@/app/_types/Post";

// 記事に引用されたDM。書いた人の吹き出しが右に来る
const DmCard: React.FC<{ dm: PostDm; isShort?: boolean }> = (props) => {
  const { dm, isShort } = props;
  const [author, partner] = dm.members;
  const messages = isShort ? dm.messages.slice(0, 3) : dm.messages;
  const rest = dm.messages.length - messages.length;
  return (
    <figure className="rounded-xl border border-line bg-ink/40 px-3 py-2.5">
      <figcaption className="mb-2 flex items-center gap-2 text-sm">
        <span className="-my-2 -mr-1 -ml-1 scale-70">
          <Avatar
            icon={partner.icon}
            color={partner.color}
            image={partner.image}
          />
        </span>
        <span className="min-w-0 truncate font-bold">{partner.name}</span>
        <span className="shrink-0 text-mute">とのDM</span>
      </figcaption>
      <ul className="space-y-1.5">
        {messages.map(({ isAuthor, text, image, sticker }, i) => (
          <li
            key={i}
            className={cn(
              "flex flex-col gap-1",
              isAuthor ? "items-end" : "items-start",
            )}
          >
            <span className="sr-only">
              {isAuthor ? author.name : partner.name}:{" "}
            </span>
            {sticker !== undefined && (
              <StickerImage sticker={sticker} className="size-20" />
            )}
            {image && (
              <Image
                src={image}
                alt="DMの画像"
                width={320}
                height={240}
                unoptimized
                className="h-auto max-h-48 w-auto max-w-[70%] rounded-xl"
              />
            )}
            {text && (
              <p
                className={cn(
                  "max-w-[80%] rounded-2xl px-3 py-1.5 leading-relaxed break-words whitespace-pre-wrap",
                  isAuthor
                    ? "rounded-br-sm bg-accent text-ink"
                    : "rounded-bl-sm bg-line",
                )}
              >
                {text}
              </p>
            )}
          </li>
        ))}
      </ul>
      {rest > 0 && <p className="mt-1.5 text-sm text-mute">ほか{rest}件</p>}
    </figure>
  );
};

export default DmCard;
