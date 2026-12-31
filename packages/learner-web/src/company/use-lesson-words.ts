"use client";

import { useAppLocale } from "@zoonk/learn/_utils/locale";
import { safeAsync } from "@zoonk/utils/error";
import { useEffect, useState } from "react";

const NONE: ReadonlyMap<string, string> = new Map();

/**
 * What a page's lessons say, for someone searching. A long page's words are many times its titles,
 * so they're asked for once somebody wants them, and titles find what they can until they're here.
 */
export function useLessonWords({
  brandSlug,
  isWanted,
}: {
  brandSlug: string | null;
  isWanted: boolean;
}): ReadonlyMap<string, string> {
  const language = useAppLocale();
  const [words, setWords] = useState(NONE);

  useEffect(() => {
    const leaving = new AbortController();

    const read = async (slug: string) => {
      const { data } = await safeAsync(async () => {
        const { readLessonWords } = await import("./read-lesson-words");
        return readLessonWords({ brandSlug: slug, language });
      });

      if (data && !leaving.signal.aborted) {
        setWords(data);
      }
    };

    if (isWanted && brandSlug) {
      void read(brandSlug);
    }

    return () => leaving.abort();
  }, [brandSlug, isWanted, language]);

  return words;
}
