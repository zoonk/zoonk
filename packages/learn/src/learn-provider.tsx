"use client";

import { useMemo } from "react";
import { type LearnAdapters, LearnAdaptersContext, useLearnAdapters } from "./learn-context";

export type { LearnAdapters } from "./learn-context";

export function LearnProvider({
  adapters,
  children,
}: {
  adapters: LearnAdapters;
  children: React.ReactNode;
}) {
  return <LearnAdaptersContext value={adapters}>{children}</LearnAdaptersContext>;
}

const NO_ANALYTICS: LearnAdapters["analytics"] = { track: () => null };

/** For someone using a learner's screens without being one, whose presses would count as study. */
export function UntrackedLearnProvider({ children }: { children: React.ReactNode }) {
  const adapters = useLearnAdapters();
  const untracked = useMemo(() => ({ ...adapters, analytics: NO_ANALYTICS }), [adapters]);

  return <LearnAdaptersContext value={untracked}>{children}</LearnAdaptersContext>;
}
