"use client";

import { createContext, use, useMemo, useState } from "react";

const ChangedContext = createContext<{
  isChanged: boolean;
  setIsChanged: (isChanged: boolean) => void;
} | null>(null);

/**
 * Around a lesson's menu and its maker, which stand apart on the page, so the menu can throw away
 * what was written since the page opened.
 */
export function ChangedLesson({ children }: { children: React.ReactNode }) {
  const [isChanged, setIsChanged] = useState(false);
  const value = useMemo(() => ({ isChanged, setIsChanged }), [isChanged]);
  return <ChangedContext value={value}>{children}</ChangedContext>;
}

/** Whether the lesson in the maker says something its page doesn't. */
export function useChangedLesson() {
  const changed = use(ChangedContext);

  if (!changed) {
    throw new Error("A lesson's menu and its maker stand inside ChangedLesson");
  }

  return changed;
}
