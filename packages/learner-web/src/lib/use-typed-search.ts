"use client";

import { safeAsync } from "@zoonk/utils/error";
import { useEffect, useEffectEvent, useState } from "react";

const TYPING_PAUSE_MS = 250;

/**
 * What `search` found a moment after the last key, with the words it's for. The last answer stays
 * while the next one is on its way. Null with nothing typed.
 */
export function useTypedSearch<Result>({
  query,
  search,
}: {
  query: string;
  search: (words: string) => Promise<Result>;
}): { result: Result; words: string } | null {
  const [found, setFound] = useState<{ result: Result; words: string } | null>(null);
  const words = query.trim();
  const ask = useEffectEvent(search);

  useEffect(() => {
    if (!words) {
      return;
    }

    let isLeft = false;

    const timer = setTimeout(async () => {
      const { data } = await safeAsync(() => ask(words));

      if (data && !isLeft) {
        setFound({ result: data, words });
      }
    }, TYPING_PAUSE_MS);

    return () => {
      isLeft = true;
      clearTimeout(timer);
    };
  }, [words]);

  return words ? found : null;
}
