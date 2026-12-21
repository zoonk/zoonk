import {
  activityContentFixtures,
  engineModeFixtures,
} from "@zoonk/testing/fixtures/activity-contents";
import { describe, expect, it } from "vitest";
import { gradeStepAnswer } from "../../lesson-player/grade-step-answer";
import { type ActivityAnswer } from "./activity-answer-schema";
import { getActivityAnswerRules } from "./activity-answers";
import { activityContentSchema, getActivityTemplate } from "./activity-templates";
import { validateActivity } from "./validate-activity";

const board = activityContentFixtures.board;
const { fields } = board;
const placement = engineModeFixtures.board.place;

function grade(values: Record<string, number>) {
  const inputs = Object.entries(values).map(([name, value]) => ({ name, value }));

  return submit(board, { inputs, kind: "inputs" });
}

function submit(input: unknown, answer: ActivityAnswer) {
  const content = activityContentSchema.parse(input);

  return gradeStepAnswer({
    answer: { answer, kind: "activity" },
    language: "en",
    step: {
      citation: null,
      content,
      id: "shop",
      image: null,
      imagePending: false,
      kind: "activity",
      marks: null,
      ...getActivityAnswerRules(content),
      position: 0,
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

describe("placing work", () => {
  it("credits either defensible stage and keeps it in feedback when another card is misplaced", () => {
    const cards = placement.fields.cards.map((card, index) =>
      index === 0 ? { ...card, accepts: ["active", "waiting"] } : card,
    );

    const task = { ...placement, fields: { ...placement.fields, cards } };

    expect(validateActivity(task).ok).toBe(true);

    const place = (pairs: Record<string, string>) => submit(task, { kind: "assignment", pairs });
    const right = { "0": "waiting", "1": "done", "2": "waiting" };

    expect(place(right)).toMatchObject({ isCorrect: true });
    expect(place({ ...right, "0": "active" })).toMatchObject({ isCorrect: true });

    expect(place({ ...right, "1": "active" })).toMatchObject({
      expected: { answer: { pairs: right } },
      isCorrect: false,
    });

    expect(place({ "0": "waiting" })).toBeNull();
    expect(place({ ...right, "0": "unknown" })).toBeNull();
  });

  it("blocks a giveaway, an impossible card and a single column solution", () => {
    for (const change of [{ state: "Already DOING!" }, { label: "To–do" }, { accepts: [] }]) {
      const cards = placement.fields.cards.map((card, index) =>
        index === 0 ? { ...card, ...change } : card,
      );

      expect(validateActivity({ ...placement, fields: { ...placement.fields, cards } }).ok).toBe(
        false,
      );
    }

    const japanese = {
      ...placement.fields,
      cards: placement.fields.cards.map((card) => ({ ...card, state: "現在作業中です。" })),
      columns: { active: "作業中", done: "完了", waiting: "未着手" },
    };

    expect(validateActivity({ ...placement, fields: japanese }).ok).toBe(false);

    const cards = placement.fields.cards.map((card) => ({ ...card, accepts: ["active"] }));

    expect(validateActivity({ ...placement, fields: { ...placement.fields, cards } }).ok).toBe(
      false,
    );

    expect(validateActivity({ ...placement, check: board.check }).ok).toBe(false);
  });
});
