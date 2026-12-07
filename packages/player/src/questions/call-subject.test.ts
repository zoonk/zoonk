import { describe, expect, it } from "vitest";
import { getCallSubject } from "./call-subject";

const MET = { met: true };
const MISSED = { met: false };
const FIX = { better: "¿Me pone un café con leche?", said: "Quiero café.", why: "Más cortés." };

function practice({
  improve = null,
  objectives = [MET, MET],
  words = [],
}: {
  improve?: typeof FIX | null;
  objectives?: { met: boolean }[];
  words?: string[];
}) {
  return {
    examTask: null,
    kind: "practice" as const,
    objectives,
    result: {
      feedback: { improve, kind: "call" as const, pronunciation: words.map((word) => ({ word })) },
    },
  };
}

function examTask(graded: string[]) {
  return {
    examTask: { criteria: [{ key: "fluency" }, { key: "accuracy" }] },
    kind: "examSpeaking" as const,
    objectives: [MET],
    result: {
      feedback: {
        criteria: graded.map((criterion) => ({ criterion })),
        kind: "examSpeaking" as const,
      },
    },
  };
}

describe(getCallSubject, () => {
  it("offers the first two practice questions that fit what the result shows", () => {
    expect(
      getCallSubject(practice({ improve: FIX, objectives: [MET, MISSED], words: ["leche"] })),
    ).toStrictEqual({ about: "call", suggestions: [{ kind: "missedGoal" }, { kind: "otherWay" }] });

    expect(getCallSubject(practice({ words: ["leche", "cuenta"] })).suggestions).toStrictEqual([
      { kind: "word", word: "leche" },
      { kind: "practiceNext" },
    ]);

    expect(getCallSubject(practice({})).suggestions).toStrictEqual([{ kind: "practiceNext" }]);
  });

  it("asks how to approach the situation alone when the call has no feedback", () => {
    const silent = { ...practice({ objectives: [MISSED] }), result: { feedback: null } };

    expect(getCallSubject(silent)).toStrictEqual({
      about: "call",
      suggestions: [{ kind: "approach" }],
    });

    expect(getCallSubject({ ...silent, kind: "checkpoint" }).about).toBe("call");
  });

  it("asks about the estimate only when the speaking mock or task has one", () => {
    const mock = { examTask: null, kind: "speakingMock" as const, objectives: [MET] };

    expect(
      getCallSubject({ ...mock, result: { feedback: { kind: "speakingMock" } } }),
    ).toStrictEqual({
      about: "speakingMock",
      suggestions: [{ kind: "estimate" }, { kind: "practiceFirst" }],
    });

    expect(getCallSubject({ ...mock, result: { feedback: null } }).suggestions).toStrictEqual([
      { kind: "practiceFirst" },
    ]);

    expect(getCallSubject(examTask(["fluency"]))).toStrictEqual({
      about: "task",
      suggestions: [{ kind: "estimate" }, { kind: "practiceFirst" }],
    });

    expect(getCallSubject(examTask(["coherence"])).suggestions).toStrictEqual([
      { kind: "practiceFirst" },
    ]);
  });
});
