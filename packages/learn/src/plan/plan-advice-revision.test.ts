import { describe, expect, it } from "vitest";
import { getPlanAdviceRevision } from "./plan-advice-revision";

function advisedPlan(planId: string) {
  return {
    areas: [],
    bases: null,
    examChoices: [],
    examDate: null,
    planId,
    steering: {
      difficultyBias: "standard" as const,
      lessonsStudied: 0,
      mocks: null,
      practice: { amount: "usual" as const, until: null },
      review: { off: false, until: null },
      skippedActivities: [],
    },
  };
}

describe(getPlanAdviceRevision, () => {
  it("keys an answer to the plan it was found for, never to another goal's plan that looks the same", () => {
    expect(getPlanAdviceRevision(advisedPlan("plan-a"))).not.toBe(
      getPlanAdviceRevision(advisedPlan("plan-b")),
    );
  });

  it("keeps the answer when the same plan comes back unchanged", () => {
    expect(getPlanAdviceRevision(advisedPlan("plan-a"))).toBe(
      getPlanAdviceRevision(advisedPlan("plan-a")),
    );
  });
});
