"use client";

import { type DraftProblem } from "@zoonk/core/brands/lesson-drafts/draft-problems";
import { useProblemWords } from "./use-screen-words";

export type Tell = (field: string) => string | undefined;

/**
 * Says what's wrong in one place's fields. What's only empty waits until someone tried to publish,
 * since everything starts empty.
 */
export function useTell({
  asked,
  problems,
  screenId,
}: {
  /** They tried to publish. */
  asked: boolean;
  problems: readonly DraftProblem[];
  /** Null for what the lesson itself has. */
  screenId: string | null;
}): Tell {
  const toWords = useProblemWords();

  return (field) => {
    const found = problems.find((one) => one.screenId === screenId && one.field === field);
    return found && (asked || found.code === "tooLong") ? toWords(found) : undefined;
  };
}
