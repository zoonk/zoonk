"use client";

import { useRef } from "react";

/** One key for the same thing sent again after a lost answer, so it's saved once, and another for anything else. */
export function useSentKey(): (said: unknown) => string {
  const sent = useRef<{ key: string; words: string } | null>(null);

  return (said) => {
    const words = JSON.stringify(said);
    const key = sent.current?.words === words ? sent.current.key : crypto.randomUUID();
    sent.current = { key, words };
    return key;
  };
}
