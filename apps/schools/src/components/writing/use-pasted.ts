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
  /** Once it's saved, so a save that didn't get through still says it next time. */
  forgetPaste: () => void;
  hasPasted: () => boolean;
  notePaste: (words: string) => void;
} {
  const hasPasted = useRef(false);
  const theirs = useRef<string[]>([]);

  const notePaste = (words: string) => {
    const pasted = bare(words);
    const isTheirs = [...theirs.current, bare(text)].some((own) => own.includes(pasted));

    if (pasted.length >= LONG_PASTE && !isTheirs) {
      hasPasted.current = true;
    }
  };

  const hasPastedNow = useCallback(() => hasPasted.current, []);

  const forgetPaste = useCallback(() => {
    hasPasted.current = false;
  }, []);

  // What they had before a cut is still theirs when it comes back.
  useEffect(() => {
    const own = bare(text);

    if (own.length > LONG_PASTE) {
      theirs.current = [...theirs.current, own].slice(-MOST_KEPT);
    }
  }, [text]);

  return { forgetPaste, hasPasted: hasPastedNow, notePaste };
}
