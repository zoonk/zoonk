"use client";

import { type ReactNode, createContext, use } from "react";

/** Tells the question's bar the learner started answering it: its own actions come back. */
const QuestionTouchContext = createContext<(() => void) | null>(null);

export function QuestionTouchProvider({
  children,
  onTouch,
}: {
  children: ReactNode;
  onTouch: () => void;
}) {
  return <QuestionTouchContext value={onTouch}>{children}</QuestionTouchContext>;
}

export function useQuestionTouch(): () => void {
  const touch = use(QuestionTouchContext);
  return () => touch?.();
}
