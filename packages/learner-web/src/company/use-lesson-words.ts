"use client";

import { useAppLocale } from "@zoonk/learn/_utils/locale";
import { safeAsync } from "@zoonk/utils/error";
import { useEffect, useState } from "react";
import { type LessonWords } from "./read-lesson-words";

const NONE: LessonWords = new Map();

/**
 * What a page's lessons say, for someone searching. A long page's words are many times its titles,
 * so they're asked for once somebody wants them, and titles find what they can until they're here:
 * `isRead` says nothing more is coming.
 */
export function useLessonWords({
  brandSlug,
  isWanted,
}: {
  brandSlug: string | null;
  isWanted: boolean;
}): { isRead: boolean; words: LessonWords } {
  const language = useAppLocale();
  const [words, setWords] = useState<LessonWords | null>(null);

  useEffect(() => {
    const leaving = new AbortController();

    const read = async (slug: string) => {
      const { data } = await safeAsync(async () => {
        const { readLessonWords } = await import("./read-lesson-words");
        return readLessonWords({ brandSlug: slug, language });
      });

      if (!leaving.signal.aborted) {
        setWords(data ?? NONE);
      }
    };

    if (isWanted && brandSlug) {
      void read(brandSlug);
    }

    return () => leaving.abort();
  }, [brandSlug, isWanted, language]);

  return { isRead: words !== null || brandSlug === null, words: words ?? NONE };
}
