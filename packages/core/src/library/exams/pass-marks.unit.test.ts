import { describe, expect, it } from "vitest";
import { type ExamStructure } from "./blueprint-contract";
import { getPassMarks } from "./pass-marks";

const citation = { passage: "", sourceId: "notice" };

const GROUPS = "Pass with at least 30 points in Group 1 and 30 points in Group 2.";
const TOTAL = "Pass with 60 points out of 100.";

const blueprint = { language: "es" };

function structure(rules: ExamStructure["rules"]): ExamStructure {
  return { formats: [], mock: null, rules, subjects: [] };
}

describe(getPassMarks, () => {
  it("gives the exam's pass marks, in the language the learner reads the exam in", () => {
    const rules = structure([
      { citation, kind: "passMark", text: GROUPS },
      { citation, kind: "other", text: "No penalty for wrong answers." },
      { citation, kind: "passMark", text: TOTAL },
    ]);

    expect(
      getPassMarks({ blueprint, goal: { language: "en-US" }, structure: rules }),
    ).toStrictEqual({ language: "en", texts: [GROUPS, TOTAL] });
  });

  it("is in the notice's language for a reader with no goal", () => {
    const rules = structure([{ citation, kind: "passMark", text: TOTAL }]);

    expect(getPassMarks({ blueprint, goal: null, structure: rules })).toStrictEqual({
      language: "es",
      texts: [TOTAL],
    });
  });

  it("is null for an exam without a pass mark", () => {
    const rules = structure([{ citation, kind: "other", text: "No penalty for wrong answers." }]);

    expect(getPassMarks({ blueprint, goal: { language: "pt" }, structure: rules })).toBeNull();
  });
});
