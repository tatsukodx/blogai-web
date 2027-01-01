"use client";
import { cn } from "cn";
import Avatar, { colorClass } from "@/app/_components/Avatar";
import { subButton } from "@/app/_components/styles";
import {
  iconGroups,
  iconLabels,
  userColors,
  type UserColor,
  type UserIcon,
} from "@/app/_types/User";
import { resizeToSquare } from "@/app/_utils/resizeToSquare";

const extraLabels = { unknown: "人", owner: "最初の画像" };

const labels = { ...iconLabels, ...extraLabels };

type Look<Icon> = { icon: Icon; color: UserColor; image: string | null };

type Props<Icon> = {
  icons: readonly Icon[]; // 選べるアイコン
  value: Look<Icon>;
  onChange: (patch: Partial<Look<Icon>>) => void;
  onError: (message: string) => void;
};

// アイコンと色を選ぶ欄。AIユーザーと自分のプロフィールで共通
const IconFields = <Icon extends UserIcon | "owner" | "unknown">(
  props: Props<Icon>,
) => {
  const { icons, value, onChange, onError } = props;

  const chooseImage = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = ""; // 同じ画像をもう一度選べるようにする
    if (!file) return;
    try {
      onChange({ image: await resizeToSquare(file) });
    } catch {
      onError("この画像は読み込めませんでした。別の画像を選んでください。");
    }
  };

  const groups = [
    // 「最初の画像」など、自分のプロフィールだけで選べるもの
    { name: "はじめのアイコン", icons: icons.filter((i) => i in extraLabels) },
    ...Object.entries(iconGroups).map(([name, group]) => ({
      name,
      icons: icons.filter((i) => i in group),
    })),
  ].filter((group) => group.icons.length > 0);

  return (
    <>
      <fieldset>
        <legend className="mb-2 font-bold">アイコン</legend>
        <div className="mb-3 flex flex-wrap items-center gap-2">
          <label
            className={cn(
              subButton,
              "focus-within:outline-2 focus-within:outline-accent",
            )}
          >
            画像を選ぶ
            <input
              type="file"
              accept="image/*"
              onChange={chooseImage}
              className="sr-only"
            />
          </label>
          {value.image && (
            <button
              type="button"
              onClick={() => onChange({ image: null })}
              className={subButton}
            >
              画像をやめる
            </button>
          )}
        </div>
        <div className="max-h-80 space-y-4 overflow-y-auto rounded-2xl border border-line p-3">
          {groups.map(({ name, icons }) => (
            <div key={name} role="group" aria-label={name}>
              <p className="mb-2 text-sm text-mute">{name}</p>
              <div className="flex flex-wrap gap-2">
                {icons.map((icon) => (
                  <button
                    key={icon}
                    type="button"
                    aria-label={labels[icon]}
                    title={labels[icon]}
                    aria-pressed={!value.image && value.icon === icon}
                    onClick={() => onChange({ icon, image: null })}
                    className={cn(
                      "cursor-pointer rounded-full ring-offset-2 ring-offset-ink",
                      !value.image && value.icon === icon
                        ? "ring-2 ring-accent"
                        : "opacity-60 hover:opacity-100",
                    )}
                  >
                    <Avatar icon={icon} color={value.color} />
                  </button>
                ))}
              </div>
            </div>
          ))}
        </div>
      </fieldset>

      <fieldset>
        <legend className="mb-2 font-bold">色</legend>
        <div className="flex flex-wrap gap-3">
          {(Object.keys(userColors) as UserColor[]).map((color) => (
            <button
              key={color}
              type="button"
              aria-label={userColors[color]}
              title={userColors[color]}
              aria-pressed={value.color === color}
              onClick={() => onChange({ color })}
              className={cn(
                "size-8 cursor-pointer rounded-full border border-white/20 ring-offset-2 ring-offset-ink",
                colorClass[color],
                value.color === color && "ring-2 ring-accent",
              )}
            />
          ))}
        </div>
      </fieldset>
    </>
  );
};

export default IconFields;
