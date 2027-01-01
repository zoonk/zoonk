"use client";

import { createContext, use, useState } from "react";

type Reading = { openId: string | null; setOpenId: (partId: string | null) => void };

const ReadingContext = createContext<Reading | null>(null);

/** Which part of a proposal is open, so the button under it can open the next one too. */
export function ReadingParts({ children }: { children: React.ReactNode }) {
  const [openId, setOpenId] = useState<string | null>(null);
  return <ReadingContext value={{ openId, setOpenId }}>{children}</ReadingContext>;
}

export function useReadingParts(): Reading {
  const reading = use(ReadingContext);

  if (!reading) {
    throw new Error("A proposal's parts open inside its page.");
  }

  return reading;
}
