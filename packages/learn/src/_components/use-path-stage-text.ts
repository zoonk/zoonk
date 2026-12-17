"use client";

import { type PathStage } from "@zoonk/core/plans/path-stage-contract";
import { useExtracted } from "next-intl";

/** A stage and how far it is, as the one sentence a screen reader hears for its name, count and bar. */
export function usePathStageText() {
  const t = useExtracted();

  return ({
    lessonsDone,
    lessonsTotal,
    number,
  }: Pick<PathStage, "lessonsDone" | "lessonsTotal" | "number">): string =>
    t({
      description:
        "Read aloud for one of the numbered parts of a learning plan, each about ten lessons long: its number and how many of its lessons are done.",
      message:
        "{total, plural, one {Stage {number, number}, {done, number} of # lesson} other {Stage {number, number}, {done, number} of # lessons}}",
      values: { done: lessonsDone, number, total: lessonsTotal },
    });
}

/** How many lessons are left before what ends the stage, named only while it's still to come. */
export function useLessonsToStageEnd() {
  const t = useExtracted();

  return ({
    end,
    lessonsDone,
    lessonsTotal,
  }: Pick<PathStage, "end" | "lessonsDone" | "lessonsTotal">): string => {
    const count = lessonsTotal - lessonsDone;
    const ahead = end?.state === "todo" ? end.kind : null;

    if (ahead === "trickster") {
      return t({
        description:
          "After a finished lesson: how many lessons are left before the quiz duel against the Trickster that ends this part of the plan.",
        message:
          "{count, plural, one {# lesson to the Trickster} other {# lessons to the Trickster}}",
        values: { count },
      });
    }

    if (ahead === "call") {
      return t({
        description:
          "After a finished lesson: how many lessons are left before the voice call that ends this part of the plan.",
        message: "{count, plural, one {# lesson to the call} other {# lessons to the call}}",
        values: { count },
      });
    }

    return t({
      description: "After a finished lesson: how many lessons are left in this part of the plan.",
      message: "{count, plural, one {# lesson left} other {# lessons left}}",
      values: { count },
    });
  };
}
