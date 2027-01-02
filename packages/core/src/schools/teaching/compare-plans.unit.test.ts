import { type SchoolClass } from "@zoonk/ai/tasks/schools/school-class-schema";
import { describe, expect, it } from "vitest";
import { comparePlans } from "./compare-plans";

type Step = SchoolClass["steps"][number];

const step = (title: string, minutes: number, more: Partial<Step> = {}): Step => ({
  board: null,
  do: `${title} in pairs.`,
  kind: "practice",
  minutes,
  say: null,
  title,
  watch: "Hands go up.",
  ...more,
});

function toPlan(steps: Step[], more: Partial<SchoolClass> = {}): { plan: SchoolClass } {
  return {
    plan: {
      activity: {
        answer: "",
        groupSize: 2,
        groups: "",
        prepare: null,
        question: "",
        safety: null,
        steps: [],
        title: "",
        trouble: "",
      },
      ahead: "",
      behind: "",
      bring: [{ thing: "Chalk", who: "class" }],
      goal: "",
      mistakes: [],
      rooms: { projector: [], tablets: [] },
      steps,
      title: "",
      ...more,
    },
  };
}

describe(comparePlans, () => {
  it("says which steps got shorter, which are new and which are gone", () => {
    const changes = comparePlans({
      after: toPlan([step("Fold", 10), step("Run", 5)], {
        bring: [
          { thing: "Chalk", who: "class" },
          { thing: "1 string", who: "pair" },
        ],
      }),
      before: toPlan([step("Fold", 15), step("Write", 10), step("Close", 5)]),
    });

    expect(changes).toStrictEqual({
      activity: false,
      bring: [{ thing: "1 string", who: "pair" }],
      gone: [
        { minutes: 10, title: "Write" },
        { minutes: 5, title: "Close" },
      ],
      steps: [
        { isNew: false, minutes: 15, words: false },
        { isNew: true, minutes: null, words: false },
      ],
    });
  });

  it("knows a renamed step by being the only one of its kind", () => {
    const { gone, steps } = comparePlans({
      after: toPlan([step("Outside", 5, { kind: "start" })]),
      before: toPlan([step("Which one?", 5, { kind: "start" })]),
    });

    expect(gone).toStrictEqual([]);
    expect(steps).toStrictEqual([{ isNew: false, minutes: null, words: true }]);
  });
});
