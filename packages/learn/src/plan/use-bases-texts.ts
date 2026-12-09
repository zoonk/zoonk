"use client";

import { type PlanPathFields } from "@zoonk/core/plans/plan-path-view-contract";
import { useExtracted } from "next-intl";
import { usePlanScreen } from "./plan-context";

export type PlanBases = NonNullable<PlanPathFields["bases"]>;
export type PlanBase = PlanBases["items"][number];
export type BaseChoice = PlanBase["choice"];

export function usePlanBases(): PlanBases | null {
  const { plan } = usePlanScreen();
  return plan.bases && plan.bases.items.length > 0 ? plan.bases : null;
}

function lessonsFor(base: PlanBase, choice: BaseChoice): number {
  if (base.studied) {
    return choice === "deep" ? Math.max(0, base.lessons.deep - base.lessons.essential) : 0;
  }

  return choice === "skip" ? 0 : base.lessons[choice];
}

/** The lessons the bases hold at each one's choice, without the ones already studied. */
export function countBaseLessons(
  bases: readonly PlanBase[],
  choiceOf: (base: PlanBase) => BaseChoice,
): number {
  return bases.reduce((sum, base) => sum + lessonsFor(base, choiceOf(base)), 0);
}

export function useLessonCount() {
  const t = useExtracted();

  return (count: number): string =>
    t("{count, plural, =0 {# lessons} one {# lesson} other {# lessons}}", { count });
}

export function useSummaryText() {
  const t = useExtracted();
  const lessonCount = useLessonCount();

  return (bases: PlanBases): string => {
    const values = {
      count: bases.items.length,
      lessons: lessonCount(countBaseLessons(bases.items, (base) => base.choice)),
    };

    const choices = new Set(bases.items.map((item) => item.choice));
    const [shared] = choices;

    if (choices.size > 1) {
      return t(
        "{count, plural, one {# prerequisite} other {# prerequisites}} · your choices · {lessons}",
        values,
      );
    }

    if (shared === "deep") {
      return t(
        "{count, plural, one {# prerequisite} other {# prerequisites}} · every lesson · {lessons}",
        values,
      );
    }

    if (shared === "quick") {
      return t(
        "{count, plural, one {# prerequisite · one short lesson} other {# prerequisites · one short lesson each}}",
        values,
      );
    }

    if (shared === "skip") {
      return t("{count, plural, one {# prerequisite} other {# prerequisites}} · skipped", values);
    }

    return t(
      "{count, plural, one {# prerequisite} other {# prerequisites}} · first lessons only · {lessons}",
      values,
    );
  };
}
