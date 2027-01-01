"use client";

import { type LessonState } from "@zoonk/core/brands/courses/lesson-state";
import { DraftAskProblem } from "@zoonk/db/enums";
import { useExtracted } from "next-intl";
import { useDraftingProblem } from "../lessons/drafted/drafting-problem";

const isAskProblem = (code: string): code is DraftAskProblem =>
  Object.hasOwn(DraftAskProblem, code);

/** What its team should know of a lesson: why our AI couldn't write it, or what its page no longer says. */
export function useLessonNote() {
  const t = useExtracted();
  const toProblem = useDraftingProblem();

  return function toNote({ gone, problem, status }: LessonState): string | null {
    if (gone.length > 0) {
      return t({
        description:
          "Under a live lesson's name: the company changed the page it was written from. {named} is what the lesson shows that isn't there anymore, such as a command.",
        message: "Your page doesn’t say this anymore: {named}",
        values: { named: gone.join(", ") },
      });
    }

    return status === "unwritten" && problem && isAskProblem(problem.code)
      ? toProblem({ from: "material", problem: problem.code, said: problem.said })
      : null;
  };
}
