"use client";
import { useId, useRef, useState } from "react";
import { flushSync } from "react-dom";
import { cn } from "cn";
import Avatar from "@/app/_components/Avatar";
import { textInput } from "@/app/_components/styles";
import type { CategoryWithCount } from "@/app/_types/Category";
import { useSession } from "@/app/_components/SessionProvider";
import type { Author, GuestProfile, Profile, User } from "@/app/_types/User";
import { useApi } from "@/app/_utils/useApi";
import { searchText } from "@/lib/searchText";

type Props = Omit<React.ComponentProps<"textarea">, "value" | "onChange"> & {
  value: string;
  onValueChange: (value: string) => void;
  inputRef?: React.RefObject<HTMLTextAreaElement | null>; // 外からカーソルの位置を知りたいとき用
  withHashtags?: boolean; // 「#」の候補も出すか
  opensUp?: boolean; // 候補を入力欄の上に出すか (画面の下にある入力欄用)
  areaClassName?: string; // 入力欄を包む枠の見た目
};

type Candidate = {
  id: string;
  name: string;
  user?: Pick<Author, "icon" | "color" | "image">; // ユーザーのときだけ
  note?: string; // 「友達」や所属。検索にも使う
};

// 「@」でユーザー、「#」でハッシュタグの候補が出る入力欄
const MentionTextarea: React.FC<Props> = (props) => {
  const {
    value,
    onValueChange,
    inputRef,
    withHashtags,
    opensUp,
    areaClassName,
    className,
    onKeyDown,
    ...rest
  } = props;
  const { data: users } = useApi<User[]>("/api/users");
  const { data: guests } = useApi<GuestProfile[]>("/api/guests");
  const { data: owner } = useApi<Profile>("/api/profile");
  const session = useSession();
  const { data: categories } = useApi<CategoryWithCount[]>("/api/categories");
  const listId = useId();
  const ownRef = useRef<HTMLTextAreaElement>(null);
  const ref = inputRef ?? ownRef;
  // 打っている途中の「@...」や「#...」。start は記号の位置。null なら候補を出さない
  const [typing, setTyping] = useState<{
    mark: "@" | "#";
    start: number;
    word: string;
  } | null>(null);
  const [active, setActive] = useState(0); // 選んでいる候補の番号
  const [query, setQuery] = useState(""); // 候補の中の検索欄に打った文字
  const areaRef = useRef<HTMLDivElement>(null);

  // 呼びかけられる人。自分は出さない
  const people: Candidate[] = [
    ...(owner && session?.role !== "owner"
      ? [{ id: "owner", name: owner.name, user: owner, note: "管理人" }]
      : []),
    ...(guests ?? [])
      .filter((g) => g.id !== `guest:${session?.id}`)
      .map((g) => ({ id: g.id, name: g.name, user: g, note: "友達" })),
    ...(users ?? []).map((user) => ({
      id: user.id,
      name: user.name,
      user,
      note: user.groups.join("、"),
    })),
  ];

  const all: Candidate[] =
    typing?.mark === "#"
      ? [...(categories ?? [])].sort((a, b) => b.postCount - a.postCount)
      : people;
  const word = searchText(query.trim() || (typing?.word ?? ""));
  const candidates = typing
    ? all.filter(
        ({ name, note = "" }) =>
          (searchText(name).includes(word) ||
            (word !== "" && searchText(note).includes(word))) &&
          // # を最後まで打ち終えたら、候補はもう要らない
          !(typing.mark === "#" && name === typing.word),
      )
    : [];
  // 検索欄を使っている間は、見つからなくても閉じない
  const isOpen = candidates.length > 0 || (!!typing && query !== "");

  const close = () => {
    setTyping(null);
    setQuery("");
  };

  // カーソルのすぐ前が「@...」か「#...」になっているかを調べる
  const check = (text: string, caret: number) => {
    const found = /(?:^|[^A-Za-z0-9._&/])([@＠#＃])([^\s@＠#＃]*)$/.exec(
      text.slice(0, caret),
    );
    const mark = found && "@＠".includes(found[1]) ? "@" : "#";
    setTyping(
      found && (mark === "@" || withHashtags)
        ? { mark, start: caret - found[2].length - 1, word: found[2] }
        : null,
    );
    setActive(0);
    setQuery("");
  };

  const choose = (item: Candidate | undefined) => {
    if (!typing || !item) return;
    const { name } = item;
    const inserted = `${typing.mark}${name} `;
    const end = typing.start + 1 + typing.word.length;
    const caret = typing.start + inserted.length;
    // 文字をすぐに画面へ反映し、名前のうしろにカーソルを置く
    // (あとから置くと、続けて打った文字の順番が入れ替わる)
    flushSync(() => {
      onValueChange(value.slice(0, typing.start) + inserted + value.slice(end));
      close();
    });
    ref.current?.focus();
    ref.current?.setSelectionRange(caret, caret);
  };

  // 候補を選ぶキーなら true。入力欄と検索欄の両方で使う
  const moveByKey = (e: React.KeyboardEvent): boolean => {
    if (isOpen && !e.nativeEvent.isComposing) {
      const count = Math.max(candidates.length, 1);
      const actions: Record<string, () => void> = {
        ArrowDown: () => setActive((active + 1) % count),
        ArrowUp: () => setActive((active - 1 + count) % count),
        Enter: () => choose(candidates[active]),
        Tab: () => choose(candidates[active]),
        Escape: () => {
          close();
          ref.current?.focus();
        },
      };
      const action = actions[e.key];
      if (action) {
        e.preventDefault();
        action();
        return true;
      }
    }
    return false;
  };

  return (
    <div
      ref={areaRef}
      className={cn("relative", areaClassName)}
      onBlur={(e) => {
        // 検索欄へ移っただけなら閉じない
        if (!areaRef.current?.contains(e.relatedTarget)) close();
      }}
    >
      <textarea
        {...rest}
        ref={ref}
        value={value}
        onChange={(e) => {
          onValueChange(e.target.value);
          check(e.target.value, e.target.selectionStart);
        }}
        onKeyDown={(e) => {
          if (!moveByKey(e)) onKeyDown?.(e);
        }}
        aria-autocomplete="list"
        aria-controls={isOpen ? listId : undefined}
        aria-activedescendant={isOpen ? `${listId}-${active}` : undefined}
        className={cn(textInput, className)}
      />
      {isOpen && (
        <div
          className={cn(
            "absolute z-30 rounded-xl border border-line bg-panel p-1 shadow-lg",
            // 画面の下の入力欄は細いので、候補は画面の幅に合わせて広げる
            opensUp
              ? "right-0 bottom-full mb-2 w-80 max-w-[calc(100vw-6rem)]"
              : "inset-x-0 top-full mt-1",
          )}
        >
          {typing?.mark === "@" && (
            <input
              type="search"
              aria-label="呼びかける相手を検索"
              placeholder="名前や所属で検索"
              value={query}
              onChange={(e) => {
                setQuery(e.target.value);
                setActive(0);
              }}
              onKeyDown={(e) => {
                // 変換を決める Enter で、コメントが送られないようにする
                if (!moveByKey(e) && e.key === "Enter") e.preventDefault();
              }}
              className={cn(textInput, "mb-1 py-1.5")}
            />
          )}
          {candidates.length === 0 && (
            <p className="px-2 py-1.5 text-sm text-mute">
              見つかりませんでした。
            </p>
          )}
          <ul
            id={listId}
            role="listbox"
            aria-label={
              typing?.mark === "#" ? "ハッシュタグ" : "呼びかける相手"
            }
            className="max-h-60 overflow-y-auto"
          >
            {candidates.map((item, i) => (
              <li
                key={item.id}
                id={`${listId}-${i}`}
                role="option"
                aria-selected={i === active}
                ref={(el) => {
                  if (i === active) el?.scrollIntoView({ block: "nearest" });
                }}
                // 入力欄からカーソルが外れて、候補が先に閉じるのを防ぐ
                onMouseDown={(e) => e.preventDefault()}
                onClick={() => choose(item)}
                className={cn(
                  "flex cursor-pointer items-center gap-2.5 rounded-lg px-2 py-1.5 hover:bg-line",
                  i === active && "bg-line",
                )}
              >
                {item.user && (
                  <Avatar
                    icon={item.user.icon}
                    color={item.user.color}
                    image={item.user.image}
                  />
                )}
                <span className="truncate font-bold">
                  {!item.user && "#"}
                  {item.name}
                </span>
                {item.note && (
                  <span className="ml-auto truncate text-sm text-mute">
                    {item.note}
                  </span>
                )}
              </li>
            ))}
          </ul>
        </div>
      )}
    </div>
  );
};

export default MentionTextarea;
