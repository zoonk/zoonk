"use client";

import { createContext, use } from "react";

type Settle = (words: string) => void;

export const QueueContext = createContext<Settle | null>(null);

/**
 * Says on the cover what a press did, and keeps it there until they go on: the next one would take its place under
 * the thumb.
 */
export function useSettle(): Settle {
  const settle = use(QueueContext);

  if (!settle) {
    throw new Error("Only the cover of somebody's queue settles.");
  }

  return settle;
}
