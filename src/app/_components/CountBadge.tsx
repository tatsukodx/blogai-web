import { cn } from "cn";

type Props = { count: number; className?: string };

// アイコンの右上に付く、赤い数字。0なら出さない
const CountBadge: React.FC<Props> = ({ count, className }) =>
  count > 0 && (
    <span
      key={count} // 数が変わるたびに、動きをやり直す
      className={cn(
        "absolute min-w-4.5 animate-pop rounded-full bg-alert px-1 text-center text-[11px] leading-4.5 font-bold text-white",
        className,
      )}
    >
      {count > 99 ? "99+" : count}
    </span>
  );

export default CountBadge;
