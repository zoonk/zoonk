import { type ClassInput } from "@zoonk/core/library/official-units/class-context";
import {
  checkClass,
  readClassAsStudent,
  readClassAsTeacher,
  solveCheck,
} from "@zoonk/core/library/official-units/judge-class";
import { type PlanFinding } from "@zoonk/core/library/official-units/school-unit-contract";
import { writePlan, writeQuestions } from "@zoonk/core/library/official-units/write-class";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { writeSchoolClass } from "./write-school-class";
import type * as swapWordsModule from "@zoonk/core/library/official-units/swap-words";

vi.mock("@zoonk/core/library/official-units/judge-class", async () => {
  const { swapWords } = await vi.importActual<typeof swapWordsModule>(
    "@zoonk/core/library/official-units/swap-words",
  );

  return {
    checkClass: vi.fn(),
    readClassAsStudent: vi.fn(),
    readClassAsTeacher: vi.fn(),
    solveCheck: vi.fn(),
    swapCheckedWords: ({ draft, findings }: Parameters<typeof swapWords>[0]) =>
      swapWords({ draft, findings, keeps: () => true }),
  };
});

vi.mock("@zoonk/core/library/official-units/write-class", () => ({
  writePlan: vi.fn(),
  writeQuestions: vi.fn(),
}));

const input = {
  code: "M6.1",
  lessons: [],
  parts: [{ asks: "Compare fractions", code: "M6.1", inClass: true, lesson: null }],
  sourceNames: [],
  unit: { language: "en", minutes: 50, stage: "youngTeens" },
} as unknown as ClassInput;

const wrongKey: PlanFinding = {
  piece: "check",
  problem: "Question 1: keyed 1/4, but the solver picked 1/2",
  reviewer: "solver",
  stops: true,
  swap: null,
};

const awkwardLine: PlanFinding = {
  piece: "plan",
  problem: "A line could be shorter",
  reviewer: "teacher",
  stops: false,
  swap: null,
};

function toReading(findings: PlanFinding[]) {
  return {
    findings,
    proofs: [
      { asks: "Compare fractions", code: "M6.1", isTaught: true, lessonId: null, model: "reader" },
    ],
  };
}

describe(writeSchoolClass, () => {
  beforeEach(() => {
    vi.mocked(checkClass).mockReturnValue([]);
    vi.mocked(readClassAsStudent).mockResolvedValue([]);
    vi.mocked(readClassAsTeacher).mockResolvedValue(toReading([]));
    vi.mocked(solveCheck).mockResolvedValue([]);

    vi.mocked(writePlan).mockImplementation(async ({ previous }) => ({
      atHome: { ask: "", do: "" },
      model: "writer",
      plan: { title: previous ? "Fixed plan" : "Plan" } as never,
    }));

    vi.mocked(writeQuestions).mockImplementation(async ({ previous }) => ({
      model: "writer",
      questions: {
        check: [],
        worksheet: { exercises: [], title: previous ? "Fixed" : "First" },
      } as never,
    }));
  });

  it("fixes only the piece with the wrong key, and tells its next readers what was wrong", async () => {
    vi.mocked(solveCheck).mockResolvedValueOnce([wrongKey]);

    const plan = await writeSchoolClass(input);

    expect(plan).toMatchObject({
      findings: [],
      fixes: 1,
      plan: { title: "Plan" },
      status: "ready",
      worksheet: { title: "Fixed" },
    });

    expect(vi.mocked(writePlan)).toHaveBeenCalledOnce();
    expect(vi.mocked(readClassAsTeacher).mock.lastCall?.[0].earlier).toStrictEqual([wrongKey]);
  });

  it("stops a class whose key stays wrong, so no teacher gives it", async () => {
    vi.mocked(solveCheck).mockResolvedValue([wrongKey]);

    const plan = await writeSchoolClass(input);

    expect(plan).toMatchObject({ findings: [wrongKey], fixes: 2, status: "stopped" });
  });

  it("puts in the words its reader gave, without writing anything again", async () => {
    vi.mocked(readClassAsTeacher).mockResolvedValueOnce(
      toReading([
        { ...awkwardLine, stops: true, swap: { from: "Plan of the class", to: "Halves" } },
      ]),
    );

    vi.mocked(writePlan).mockResolvedValue({
      atHome: { ask: "", do: "" },
      model: "writer",
      plan: { title: "Plan of the class" } as never,
    });

    const plan = await writeSchoolClass(input);

    expect(plan).toMatchObject({ fixes: 1, plan: { title: "Halves" }, status: "ready" });
    expect(vi.mocked(writePlan)).toHaveBeenCalledOnce();
    expect(vi.mocked(writeQuestions)).toHaveBeenCalledOnce();
  });

  it("never keeps a class from its teacher over what goes home, which nobody gets then", async () => {
    vi.mocked(readClassAsTeacher).mockResolvedValue(
      toReading([{ ...awkwardLine, piece: "home", stops: true }]),
    );

    const plan = await writeSchoolClass(input);

    expect(plan).toMatchObject({ atHome: null, fixes: 1, status: "ready" });
  });

  it("gives a class its readers would only word another way", async () => {
    vi.mocked(readClassAsTeacher).mockResolvedValue(toReading([awkwardLine]));

    const plan = await writeSchoolClass(input);

    expect(plan).toMatchObject({ fixes: 1, status: "ready" });
  });
});
