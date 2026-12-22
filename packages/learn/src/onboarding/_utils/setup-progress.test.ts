import { describe, expect, it } from "vitest";
import { getSetupProgress } from "./setup-progress";

describe(getSetupProgress, () => {
  it("has no dashes for one question, whatever follows it", () => {
    expect(
      getSetupProgress({
        current: "level",
        history: [],
        queue: { given: [] },
        view: { goal: { kind: "learn" }, steps: ["level", "work", "tools", "placement", "plan"] },
      }),
    ).toBeNull();
  });

  it("gives a language's level test offer a dash, as its card counts it", () => {
    expect(
      getSetupProgress({
        current: "level",
        history: [],
        queue: { given: [] },
        view: { goal: { kind: "language" }, steps: ["level", "placement", "plan"] },
      }),
    ).toStrictEqual({ current: 0, total: 2 });
  });

  it("counts the questions about the learner on their own, as their intro does", () => {
    expect(
      getSetupProgress({
        current: "tools",
        history: ["level", "work"],
        queue: { given: [{ question: "level" }, { question: "work" }] },
        view: { steps: ["tools", "conditions", "plan"] },
      }),
    ).toStrictEqual({ current: 1, total: 3 });
  });

  it("adds a dash ahead for a question an answer brings", () => {
    const before = getSetupProgress({
      current: "examChoice",
      history: ["level"],
      queue: { given: [{ question: "level" }] },
      view: { steps: ["examChoice", "plan"] },
    });

    const after = getSetupProgress({
      current: "target",
      history: ["level", "examChoice"],
      queue: { given: [{ question: "level" }, { question: "examChoice" }] },
      view: { steps: ["target", "plan"] },
    });

    expect(before).toStrictEqual({ current: 1, total: 2 });
    expect(after).toStrictEqual({ current: 2, total: 3 });
  });

  it("keeps a question's place when its refused answer brings it back", () => {
    expect(
      getSetupProgress({
        current: "targetDate",
        history: ["target"],
        queue: { given: [{ question: "target" }] },
        view: { steps: ["targetDate", "level", "plan"] },
      }),
    ).toStrictEqual({ current: 1, total: 3 });
  });

  it("leaves out a country settled before the learner opened setup, as the card does", () => {
    expect(
      getSetupProgress({
        current: "level",
        history: ["contentCountry"],
        queue: { given: [] },
        view: { goal: { kind: "learn" }, steps: ["level", "work", "plan"] },
      }),
    ).toBeNull();
  });
});
