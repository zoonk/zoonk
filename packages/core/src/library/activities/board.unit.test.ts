import { activityContentFixtures } from "@zoonk/testing/fixtures/activity-contents";
import { describe, expect, it } from "vitest";
import { gradeStepAnswer } from "../../lesson-player/grade-step-answer";
import { activityContentSchema, getActivityTemplate } from "./activity-templates";
import { validateActivity } from "./validate-activity";

const board = activityContentFixtures.board;
const { fields } = board;
const content = activityContentSchema.parse(board);

function grade(values: Record<string, number>) {
  const inputs = Object.entries(values).map(([name, value]) => ({ name, value }));

  return gradeStepAnswer({
    answer: { answer: { inputs, kind: "inputs" }, kind: "activity" },
    language: "en",
    step: {
      citation: null,
      content,
      id: "shop",
      image: null,
      imagePending: false,
      kind: "activity",
      marks: null,
      minTolerance: null,
      position: 0,
      roundedAnswer: null,
      skillId: null,
    },
  });
}

describe("board", () => {
  it("keeps the queue in order, fills vacancies next morning and replays both weeks without a score", () => {
    const partial = { day: 3, limit: 2, previous: 6 };

    expect(getActivityTemplate("board")?.read(fields, partial)).toMatchObject({
      complete: false,
      readings: { progress: [1, 1, 0.5, 1 / 3, 0, 0], runs: [{ done: [0], limit: 6 }] },
    });

    expect(grade(partial)).toBeNull();

    expect(grade({ day: 5, limit: 6 })).toMatchObject({
      checked: false,
      readings: { runs: [{ done: [0], limit: 6 }] },
    });

    expect(grade({ ...partial, day: 5 })).toMatchObject({
      checked: false,
      feedback: board.check.explanation,
      readings: {
        kind: "board",
        runs: [
          { done: [0], limit: 6 },
          { done: [0, 1, 2, 3], limit: 2 },
        ],
      },
    });
  });

  it("rejects impossible histories and claimed outcomes", () => {
    const cases: Record<string, number>[] = [
      { day: 6 },
      { limit: 3 },
      { previous: 2 },
      { previous: 1 },
      { done: 6 },
    ];

    for (const invalid of cases) {
      expect(grade({ day: 5, limit: 2, ...invalid })).toBeNull();
    }
  });

  it("refuses ambiguous cards, idle days and comparisons that teach nothing", () => {
    for (const invalid of [
      { cards: fields.cards.map((card) => ({ ...card, label: "Same" })) },
      { columns: { ...fields.columns, done: " doing " } },
      { limits: { high: 7, low: 1 } },
      { capacity: 100 },
      { capacity: 1 },
    ]) {
      expect(validateActivity({ ...board, fields: { ...fields, ...invalid } }).ok).toBe(false);
    }
  });
});
