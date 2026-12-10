import { type GoalUnderstanding } from "@zoonk/ai/tasks/goals/understand-goal";
import { describe, expect, it } from "vitest";
import { getMaterialIntent } from "./material-intent";

const SOURCES = ["0b6c6f4e-6a1b-4c86-9f0e-5c2f0d2b7a11"];

function goals(goal: {
  examName?: string;
  kind: "exam" | "language" | "learn";
}): GoalUnderstanding {
  return {
    followUps: [],
    goals: [
      {
        countryDependent: false,
        subject: "biology",
        subjectIsDiscipline: true,
        title: "Biology",
        ...goal,
      },
    ],
    route: "goals",
  };
}

describe(getMaterialIntent, () => {
  it("keeps the learner's own choice", () => {
    expect(
      getMaterialIntent({
        chosen: "understand",
        sourceIds: SOURCES,
        understanding: goals({ kind: "exam" }),
      }),
    ).toBe("understand");
  });

  it("reads a test that names no public exam as one on the material", () => {
    expect(
      getMaterialIntent({
        chosen: null,
        sourceIds: SOURCES,
        understanding: goals({ kind: "exam" }),
      }),
    ).toBe("exam");
  });

  it("keeps no intent for a public exam the material helps with", () => {
    expect(
      getMaterialIntent({
        chosen: null,
        sourceIds: SOURCES,
        understanding: goals({ examName: "ENEM", kind: "exam" }),
      }),
    ).toBeNull();
  });

  it("reads learning as understanding the material", () => {
    expect(
      getMaterialIntent({
        chosen: null,
        sourceIds: SOURCES,
        understanding: goals({ kind: "learn" }),
      }),
    ).toBe("understand");
  });

  it("keeps no intent for a language, a question or no material", () => {
    expect(
      getMaterialIntent({
        chosen: null,
        sourceIds: SOURCES,
        understanding: goals({ kind: "language" }),
      }),
    ).toBeNull();

    expect(
      getMaterialIntent({
        chosen: null,
        sourceIds: SOURCES,
        understanding: { question: "What is mitosis?", route: "explain" },
      }),
    ).toBeNull();

    expect(
      getMaterialIntent({ chosen: null, sourceIds: [], understanding: goals({ kind: "learn" }) }),
    ).toBeNull();
  });
});
