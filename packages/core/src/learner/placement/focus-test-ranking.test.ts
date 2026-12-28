import { db, eq, tables } from "@zoonk/db";
import { attemptFixture } from "@zoonk/testing/fixtures/learner";
import { planChangeFixture } from "@zoonk/testing/fixtures/plan-changes";
import { studySessionFixture } from "@zoonk/testing/fixtures/study-sessions";
import { describe, expect, it } from "vitest";
import { pickInPlacement } from "../../_test-utils/shown-choice";
import { readBlueprintContent } from "../../library/exams/save-exam-blueprint";
import { parsePlanSettings } from "../../plans/path/plan-state";
import { PLAN_SHOWN, examTestGoalFixture } from "../_test-utils/exam-test-goal";
import { NEW_FOCUS_TEST_RECORD } from "./focus-test-state";
import { getGoalPlacement } from "./get-goal-placement";

const STARTED = { focusTest: { ...NEW_FOCUS_TEST_RECORD, startedAt: "2020-01-01T00:00:00.000Z" } };

const CASES = [
  {
    answer: { dontKnow: true },
    asked: "Target",
    expected: "Target",
    name: "a missed subject",
    subjectState: "answered",
    target: "Target",
    ticked: false,
  },
  {
    answer: { dontKnow: true },
    asked: "Light",
    expected: "Target",
    name: "an unasked subject",
    subjectState: "notAsked",
    target: "Target",
    ticked: false,
  },
  {
    answer: "right",
    asked: "Target",
    expected: "Other",
    name: "a subject answered right",
    subjectState: "answered",
    target: "Target",
    ticked: false,
  },
  {
    answer: { dontKnow: true },
    asked: "Light",
    expected: "Essay",
    name: "a written subject",
    subjectState: "notChecked",
    target: "Essay",
    ticked: false,
  },
  {
    answer: { dontKnow: true },
    asked: "Light",
    expected: "Target",
    name: "a subject ticked as known but never asked",
    subjectState: "notAsked",
    target: "Target",
    ticked: true,
  },
] as const;

async function readFocusRows(goalId: string) {
  const result = await getGoalPlacement({ goalId });
  return result.status === "ready" && result.placement.focusTest?.checkpoint?.focus?.rows;
}

describe("the Focus test ranking acceptance examples", () => {
  it.each([
    { expected: "Target", source: "focusTest" },
    { expected: "Target", source: "mock" },
    { expected: "Other", source: "learner" },
  ])("uses the incumbent margin only for a $source focus", async ({ expected, source }) => {
    const { goal, items, plan, subjectOf, user } = await examTestGoalFixture({
      goal: { ...PLAN_SHOWN, details: { ...PLAN_SHOWN.details, ...STARTED }, timezone: "UTC" },
      subjects: [
        { name: "Target", questions: 100 },
        { name: "Other", questions: 109 },
        { name: "Light", questions: 1 },
      ],
    });

    const areas = ["Target"];

    await db
      .update(tables.plans)
      .set({ settings: { ...parsePlanSettings(plan.settings), focusAreas: areas } })
      .where(eq(tables.plans.id, plan.id));

    await planChangeFixture({
      payload: { operations: [{ areas, kind: "focusAreas" }], source },
      planId: plan.id,
      status: "applied",
    });

    const answered = items.find((item) => subjectOf(item.skillId) === "Light")!;

    await attemptFixture({
      isPlacement: true,
      itemId: answered.id,
      skillId: answered.skillId,
      userId: user.id,
    });

    await expect(readFocusRows(goal.id)).resolves.toMatchObject([{ subject: { name: expected } }]);
  });

  it.each(CASES)("ranks $name from saved answers and exam importance", async (sample) => {
    const { blueprint, goal, items, subjectOf, user } = await examTestGoalFixture({
      goal: {
        details: {
          answered: ["target", "level", "targetDate", "buddy"],
          ...STARTED,
          ...(sample.ticked && { knownSubjects: [sample.target], level: "advanced" }),
        },
      },
      subjects: [
        { name: sample.target, questions: 10 },
        { name: "Other", questions: 9 },
        { name: "Light", questions: 1 },
      ],
    });

    if (sample.target === "Essay") {
      const { structure } = readBlueprintContent(blueprint);

      await db
        .update(tables.examBlueprints)
        .set({
          structure: {
            ...structure,
            subjects: (structure?.subjects ?? []).map((subject, index) => ({
              ...subject,
              weight: [0.6, 0.35, 0.05][index],
            })),
          },
        })
        .where(eq(tables.examBlueprints.id, blueprint.id));
    }

    const item = items.find((entry) => subjectOf(entry.skillId) === sample.asked)!;

    await attemptFixture({
      answer:
        sample.answer === "right" ? await pickInPlacement({ itemId: item.id }) : sample.answer,
      isCorrect: sample.answer === "right",
      isPlacement: true,
      itemId: item.id,
      skillId: item.skillId,
      userId: user.id,
    });

    const result = await getGoalPlacement({ goalId: goal.id });

    expect(result.status).toBe("ready");

    const focus = result.status === "ready" ? result.placement.focusTest : null;

    expect(focus?.checkpoint?.focus?.rows).toMatchObject([{ subject: { name: sample.expected } }]);

    expect(focus?.subjects[0]).toMatchObject({
      asked: sample.asked === sample.target ? 1 : 0,
      state: sample.subjectState,
    });

    expect(focus?.subjects[0]?.part).toBe(sample.target === "Essay" ? "written" : null);
  });

  it("keeps a subject answered right behind a missed one after practice misses", async () => {
    const { goal, items, subjectOf, user } = await examTestGoalFixture({
      goal: { details: { answered: ["target", "level", "targetDate", "buddy"], ...STARTED } },
      subjects: [
        { name: "Known", questions: 10 },
        { name: "Missed", questions: 10 },
        { name: "Light", questions: 1 },
      ],
    });

    const known = items.find((item) => subjectOf(item.skillId) === "Known")!;
    const missed = items.find((item) => subjectOf(item.skillId) === "Missed")!;

    const practice = await studySessionFixture({ userId: user.id });

    await attemptFixture({
      isCorrect: true,
      isPlacement: true,
      itemId: known.id,
      skillId: known.skillId,
      userId: user.id,
    });

    await attemptFixture({
      answer: { dontKnow: true },
      isCorrect: false,
      isPlacement: true,
      itemId: missed.id,
      skillId: missed.skillId,
      userId: user.id,
    });

    await Promise.all(
      [1, 2, 3, 4].map(() =>
        attemptFixture({
          isCorrect: false,
          itemId: known.id,
          skillId: known.skillId,
          studySessionId: practice.id,
          userId: user.id,
        }),
      ),
    );

    await expect(readFocusRows(goal.id)).resolves.toMatchObject([{ subject: { name: "Missed" } }]);
  });
});
