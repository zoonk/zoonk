"use client";

import { type PlanContent } from "@zoonk/core/schools/library/plan-content";
import { countGroups, listClassSets } from "@zoonk/core/schools/teaching/class-sets";
import { useExtracted } from "next-intl";

const PAIR = 2;

type Activity = PlanContent["plan"]["activity"];

/** How a class is split for its activity, with the number of pairs or groups once somebody knows the class. */
export function useGroupsLine({
  groupSize,
  students,
}: Pick<Activity, "groupSize"> & { students: number | null }): string {
  const t = useExtracted();

  if (groupSize === null) {
    return t({ description: "The whole class does an activity together.", message: "Everyone" });
  }

  if (groupSize === 1) {
    return t({ description: "Each student does an activity alone.", message: "Alone" });
  }

  if (!students) {
    return groupSize === PAIR
      ? t({ description: "Students do an activity two by two.", message: "In pairs" })
      : t({
          description: "Students do an activity in groups of {size}.",
          message: "In groups of {size, number}",
          values: { size: groupSize },
        });
  }

  const count = countGroups({ groupSize, students });
  const isEven = students % groupSize === 0;

  if (groupSize === PAIR) {
    return isEven || students === 1
      ? t({
          description: "How many pairs a class makes for an activity.",
          message: "{count, plural, one {# pair} other {# pairs}}",
          values: { count },
        })
      : t({
          description: "How many pairs a class with an odd number of students makes.",
          message: "{count, plural, one {1 group of 3} other {# pairs, one of them with 3}}",
          values: { count },
        });
  }

  return isEven
    ? t({
        description: "How many groups a class makes for an activity.",
        message:
          "{count, plural, one {# group of {size, number}} other {# groups of {size, number}}}",
        values: { count, size: groupSize },
      })
    : t({
        description: "How many groups a class makes when it doesn't divide evenly.",
        message:
          "{count, plural, one {# group of {size, number} or fewer} other {# groups of {size, number} or fewer}}",
        values: { count, size: groupSize },
      });
}

/** What to take to class, under who each thing is for. */
export function useClassSets({
  plan: { activity, bring },
  students,
}: {
  plan: Pick<PlanContent["plan"], "activity" | "bring">;
  students: number | null;
}) {
  const t = useExtracted();

  const names = {
    class: t({
      description: "What a teacher brings once, for everybody.",
      message: "For the class",
    }),
    group: t({ description: "What a teacher brings for each group.", message: "For each group" }),
    pair: t({ description: "What a teacher brings for each pair.", message: "For each pair" }),
    student: t({
      description: "What a teacher brings for each student.",
      message: "For each student",
    }),
  };

  return listClassSets({ bring, groupSize: activity.groupSize, students }).map((set) => ({
    ...set,
    name: names[set.who],
  }));
}
