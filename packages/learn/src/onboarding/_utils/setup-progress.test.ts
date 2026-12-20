import { describe, expect, it } from "vitest";
import { getProfileProgress, getSetupProgress } from "./setup-progress";

describe(getSetupProgress, () => {
  it("keeps the total when a beginner skips placement", () => {
    const before = getSetupProgress({
      current: "level",
      history: ["targetDate"],
      view: { steps: ["level", "buddy", "placement", "plan"] },
    });

    const after = getSetupProgress({
      current: "buddy",
      history: ["targetDate", "level"],
      view: { steps: ["buddy", "plan"] },
    });

    expect(before).toStrictEqual({ current: 1, total: 4 });
    expect(after).toStrictEqual({ current: 2, total: 4 });
  });

  it("gives a language's level test offer a dash, as a question", () => {
    expect(
      getSetupProgress({
        current: "placement",
        history: [],
        view: { goal: { kind: "language" }, steps: ["placement", "plan"] },
      }),
    ).toStrictEqual({ current: 0, total: 2 });
  });

  it("ends on the plan, with no dashes for a plan no question led to", () => {
    expect(
      getSetupProgress({
        current: "plan",
        history: ["level", "buddy", "placement"],
        view: { steps: ["plan"] },
      }),
    ).toStrictEqual({ current: 2, total: 3 });

    expect(
      getSetupProgress({ current: "plan", history: [], view: { steps: ["plan"] } }),
    ).toBeNull();
  });

  it("counts from the first question, and adds a dash ahead for a question an answer brings", () => {
    const before = getSetupProgress({
      current: "examChoice",
      history: ["level"],
      view: { steps: ["examChoice", "buddy", "plan"] },
    });

    const after = getSetupProgress({
      current: "target",
      history: ["level", "examChoice"],
      view: { steps: ["target", "buddy", "plan"] },
    });

    expect(before).toStrictEqual({ current: 1, total: 4 });
    expect(after).toStrictEqual({ current: 2, total: 5 });
  });

  it("keeps a question's place when its refused answer brings it back", () => {
    expect(
      getSetupProgress({
        current: "targetDate",
        history: ["target"],
        view: { steps: ["targetDate", "level", "plan"] },
      }),
    ).toStrictEqual({ current: 1, total: 4 });
  });
});

describe("profile steps", () => {
  const steps = ["work", "tools", "conditions", "learningSupport", "plan"] as const;

  it("share one dash of the setup's dashes", () => {
    expect(
      getSetupProgress({ current: "tools", history: ["level", "work"], view: { steps } }),
    ).toStrictEqual({ current: 1, total: 3 });

    expect(
      getSetupProgress({
        current: "plan",
        history: ["level", "work", "tools", "conditions", "learningSupport"],
        view: { steps: ["plan"] },
      }),
    ).toStrictEqual({ current: 2, total: 3 });
  });

  it("count this run's profile screens", () => {
    expect(
      getProfileProgress({
        current: "tools",
        history: ["level", "work"],
        view: { steps: steps.slice(1) },
      }),
    ).toStrictEqual({ canSkipAll: true, current: 2, total: 4 });

    expect(
      getProfileProgress({
        current: "conditions",
        history: ["level"],
        view: { steps: ["conditions", "learningSupport", "plan"] },
      }),
    ).toStrictEqual({ canSkipAll: true, current: 1, total: 2 });

    expect(
      getProfileProgress({
        current: "learningSupport",
        history: ["conditions"],
        view: { steps: ["learningSupport", "plan"] },
      }),
    ).toStrictEqual({ canSkipAll: false, current: 2, total: 2 });

    expect(getProfileProgress({ current: "plan", history: [], view: { steps } })).toBeNull();
  });
});
