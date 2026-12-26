"use client";

import { useCallback, useEffect, useRef } from "react";

/** Enough to hold what they cut and put back, and no more. */
const MOST_KEPT = 20;

/** A word or a line is how anyone types. This is a piece somebody would want to know about. */
const LONG_PASTE = 120;

function bare(words: string): string {
  return words.replaceAll(/\s+/gu, " ").trim();
}

/**
 * Notes a long paste, once for each save. Moving their own words around isn't one: what was in the text, or
 * was cut out of it since the page opened, is theirs.
 */
export function usePasted(text: string): {
  /** How many no save has said yet. */
  countPastes: () => number;
  /** Once a save said them. One pasted while it was on its way is still to be said. */
  forgetPastes: (said: number) => void;
  notePaste: (words: string) => void;
} {
  const unsaid = useRef(0);
  const theirs = useRef<string[]>([]);

  const notePaste = (words: string) => {
    const pasted = bare(words);
    const isTheirs = [...theirs.current, bare(text)].some((own) => own.includes(pasted));

    if (pasted.length >= LONG_PASTE && !isTheirs) {
      unsaid.current += 1;
    }
  };

  const countPastes = useCallback(() => unsaid.current, []);

  const forgetPastes = useCallback((said: number) => {
    unsaid.current -= said;
  }, []);

  // What they had before a cut is still theirs when it comes back.
  useEffect(() => {
    const own = bare(text);

    if (own.length >= LONG_PASTE) {
      theirs.current = [...theirs.current, own].slice(-MOST_KEPT);
    }
  }, [text]);

  return { countPastes, forgetPastes, notePaste };
}
