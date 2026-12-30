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
        "Read aloud for one of the numbered parts of a learning plan, each a few lessons long: its number and how many of its lessons are done.",
      message:
        "{total, plural, one {Stage {number, number}, {done, number} of # lesson} other {Stage {number, number}, {done, number} of # lessons}}",
      values: { done: lessonsDone, number, total: lessonsTotal },
    });
}
