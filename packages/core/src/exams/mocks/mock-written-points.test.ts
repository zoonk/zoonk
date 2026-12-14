import { describe, expect, it } from "vitest";
import {
  rowCalibrationFixture,
  weightedResiduals,
} from "../essays/_test-utils/writing-calibration";
import { CGU } from "./_test-utils/cgu-written";
import { analyzeMock } from "./mock-analysis";
import { type MockConditions } from "./mock-contract";
import { snapshotMockWriting, withMockWrittenPoints } from "./mock-written-points";

const CALIBRATION = [
  rowCalibrationFixture({
    residuals: {
      over: weightedResiduals(Array.from({ length: 40 }, () => 0.02)),
      under: weightedResiduals(Array.from({ length: 40 }, () => 0)),
    },
  }),
];

const ESSAYS = [
  { itemId: "short", taskKey: "short" },
  { itemId: "long", taskKey: "long" },
];

const CONDITIONS: MockConditions = {
  day: null,
  examQuestions: null,
  fullLength: false,
  partialCredit: "allOrNothing",
  purpose: "practice",
  reused: 0,
  scoring: "raw",
  sections: [],
  shape: { area: null, day: null, kind: "written" },
  startTime: null,
  timeZone: null,
  timedOutSections: [],
  wrongPenalty: 0,
  ...snapshotMockWriting({ day: null, essays: ESSAYS, structure: CGU }),
};

const RESULT = analyzeMock({
  answers: [],
  conditions: CONDITIONS,
  minutesUsed: 0,
  preparation: null,
  previous: null,
});

function graded({ high, low, max }: { high: number; low: number; max: number }) {
  return { calibration: CALIBRATION, kind: "points" as const, max, total: { high, low } };
}

describe(withMockWrittenPoints, () => {
  it("does not judge a part when it asked fewer items than the notice requires", () => {
    const structure = structuredClone(CGU);
    const short = structure.mock?.sections.find(({ kind }) => kind === "written")?.tasks?.[0];

    if (!short) {
      throw new Error("Expected a short written task");
    }

    short.count = 2;

    expect(
      withMockWrittenPoints({
        conditions: {
          ...CONDITIONS,
          ...snapshotMockWriting({ day: null, essays: ESSAYS, structure }),
        },
        essays: [],
        grades: new Map([
          ["short", graded({ high: 30, low: 30, max: 30 })],
          ["long", graded({ high: 70, low: 70, max: 70 })],
        ]),
        numericBlankItems: new Set(),
        result: RESULT,
      }),
    ).toMatchObject({
      points: { written: [{ range: { high: 130, low: 130 }, standing: "unmeasured" }] },
    });
  });

  it("measures only this sitting and leaves missing feedback unjudged", () => {
    const short = graded({ high: 20, low: 18, max: 30 });
    const elsewhere = graded({ high: 69, low: 67, max: 70 });

    expect(
      withMockWrittenPoints({
        conditions: CONDITIONS,
        essays: [{ itemId: "long", status: "pending" }],
        grades: new Map([
          ["short", short],
          ["another-sitting", elsewhere],
        ]),
        numericBlankItems: new Set(),
        result: RESULT,
      }),
    ).toMatchObject({
      points: {
        written: [
          {
            pending: true,
            range: null,
            standing: "unmeasured",
            tasks: [{ range: { high: 20, low: 18 } }, { range: null }],
          },
        ],
      },
    });

    const result = withMockWrittenPoints({
      conditions: CONDITIONS,
      essays: [],
      grades: new Map([
        ["short", short],
        ["long", graded({ high: 36, low: 33, max: 70 })],
      ]),
      numericBlankItems: new Set(),
      result: RESULT,
    });

    expect(result?.points?.written?.[0]?.standing).toBe("overlaps");
    expect(result?.points?.written?.[0]?.range?.low).toBeCloseTo(51, 8);
    expect(result?.points?.written?.[0]?.range?.high).toBeCloseTo(56, 8);
  });

  it("shows a blank as zero and leaves a part without a grade unmeasured", () => {
    expect(
      withMockWrittenPoints({
        conditions: CONDITIONS,
        essays: [],
        grades: new Map([["short", graded({ high: 20, low: 18, max: 30 })]]),
        numericBlankItems: new Set(["long"]),
        result: RESULT,
      }),
    ).toMatchObject({
      points: {
        written: [
          {
            range: { high: 20, low: 18 },
            standing: "unmeasured",
            tasks: [{}, { range: { high: 0, low: 0 } }],
          },
        ],
      },
    });
  });
});
