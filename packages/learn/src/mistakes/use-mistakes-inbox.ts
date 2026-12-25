"use client";

import { useMediaQuery } from "@zoonk/ui/hooks/use-media-query";
import { useState } from "react";

/** Tailwind's `lg`. */
const INBOX_QUERY = "(min-width: 64rem)";

/**
 * The notebook's skills: from `lg` a list beside one skill's mistakes, under it folds that open and
 * close on their own, so opening one never moves the row the learner tapped. Both start on the first.
 */
export function useMistakesInbox(keys: readonly string[]) {
  const isInbox = useMediaQuery(INBOX_QUERY);

  const [shown, setShown] = useState<string | null>(keys[0] ?? null);
  const [opened, setOpened] = useState<ReadonlySet<string>>(() => new Set(keys.slice(0, 1)));
  const current = shown !== null && keys.includes(shown) ? shown : (keys[0] ?? null);

  const select = (key: string) => {
    const closes = !isInbox && opened.has(key);

    setShown(key);

    setOpened((open) =>
      closes ? new Set([...open].filter((each) => each !== key)) : new Set([...open, key]),
    );
  };

  return {
    isInbox,
    isShown: (key: string) => (isInbox ? current === key : opened.has(key)),
    select,
  };
}
