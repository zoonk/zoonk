import { type PlanItemStatus, db, eq, foundRow, matching, tables } from "@zoonk/db";
import { goalFixture, planFixture, planItemFixture } from "@zoonk/testing/fixtures/goals";
import { learningEventFixture } from "@zoonk/testing/fixtures/learning-events";
import { libraryLessonFixture } from "@zoonk/testing/fixtures/library-lessons";
import { dailyProgressFixtureMany } from "@zoonk/testing/fixtures/progress";
import { userFixture } from "@zoonk/testing/fixtures/users";
import { countDatabaseStatements } from "@zoonk/testing/statement-counter";
import { describe, expect, it } from "vitest";
import { loadMilestoneCounts } from "./award-milestones";
import {
  GLASSES_TARGETS,
  type MilestoneCounts,
  getEarnedGlasses,
  getGlassesProgress,
} from "./milestone-rules";

const EMPTY_COUNTS: MilestoneCounts = {
  capsulesOpened: 0,
  daysStudied: 0,
  finalStages: 0,
  stages: 0,
};

async function expectCounts(userId: string, counts: MilestoneCounts): Promise<void> {
  const measured = await countDatabaseStatements(() => loadMilestoneCounts(userId));

  expect(measured.writes).toBe(0);

  expect(measured.result).toStrictEqual({
    capsulesOpened: Math.min(counts.capsulesOpened, GLASSES_TARGETS.capsulesOpened),
    daysStudied: Math.min(counts.daysStudied, GLASSES_TARGETS.daysStudied),
    finalStages: Math.min(counts.finalStages, GLASSES_TARGETS.finalStages),
    stages: Math.min(counts.stages, GLASSES_TARGETS.stages),
  });

  expect(getGlassesProgress(measured.result)).toStrictEqual(getGlassesProgress(counts));

  expect(getEarnedGlasses(measured.result)).toStrictEqual(getEarnedGlasses(counts));
}

async function unfinishedEvent(attrs: Parameters<typeof learningEventFixture>[0]) {
  const row = await learningEventFixture(attrs);

  return db
    .update(tables.learningEvents)
    .set({ endedAt: null })
    .where(eq(tables.learningEvents.id, row.id))
    .returning()
    .then(foundRow);
}

/** A language's lessons, one a stage, up to the call that follows them. */
function calledStages(first: number, statuses: readonly PlanItemStatus[]) {
  return statuses.map((status, index) =>
    index === statuses.length - 1
      ? {
          facts: { firstLessonKey: "lesson:first" },
          kind: "checkpoint" as const,
          stageId: first + index - 1,
          status,
        }
      : { kind: "lesson" as const, stageId: first + index, status },
  );
}

describe("saturated milestone counts preserve all consumer outputs", () => {
  it.each([1])("capsules at target offset %i", async (offset) => {
    expect.hasAssertions();

    const user = await userFixture();
    const count = GLASSES_TARGETS.capsulesOpened + offset;

    const rows = await Promise.all(
      Array.from({ length: count }, () =>
        learningEventFixture({ kind: "review", lessonKind: "capsule", userId: user.id }),
      ),
    );

    await Promise.all([
      db
        .update(tables.learningEvents)
        .set({ endedAt: null })
        .where(
          matching.learningEvents({
            id: { in: rows.filter((_, index) => index % 2 === 0).map((row) => row.id) },
          }),
        ),
      learningEventFixture({ kind: "lesson", lessonKind: "capsule", userId: user.id }),
      learningEventFixture({ kind: "review", lessonKind: "library", userId: user.id }),
    ]);

    await expectCounts(user.id, { ...EMPTY_COUNTS, capsulesOpened: count });
  });

  it.each([-1, 1])("days studied at target offset %i", async (offset) => {
    expect.hasAssertions();

    const user = await userFixture();
    const count = GLASSES_TARGETS.daysStudied + offset;

    await dailyProgressFixtureMany([
      ...Array.from({ length: count }, (_, index) => ({
        date: new Date(Date.UTC(2026, 9, index + 1)),
        lessonsCompleted: index + 1,
        userId: user.id,
      })),
      {
        date: new Date("2026-11-01T00:00:00Z"),
        lessonsCompleted: 0,
        timeSpentSeconds: 600,
        userId: user.id,
      },
    ]);

    await expectCounts(user.id, { ...EMPTY_COUNTS, daysStudied: count });
  });

  it.each([
    { finalStages: 0, lessonKind: "boss" },
    { finalStages: GLASSES_TARGETS.stages + 1, lessonKind: "finalBoss" },
  ])("$lessonKind fights won past the target", async ({ finalStages, lessonKind }) => {
    expect.hasAssertions();

    const user = await userFixture();
    const count = GLASSES_TARGETS.stages + 1;
    const fight = { kind: "checkpoint" as const, lessonKind, userId: user.id };
    const won = { ...fight, correctAnswers: 5, incorrectAnswers: 2 };

    await Promise.all([
      ...Array.from({ length: count }, () => learningEventFixture(won)),
      learningEventFixture({ ...fight, correctAnswers: 4, incorrectAnswers: 3 }),
      unfinishedEvent(won),
      learningEventFixture({ ...won, kind: "review" }),
    ]);

    await expectCounts(user.id, { ...EMPTY_COUNTS, finalStages, stages: count });
  });

  it("counts the stages up to each of a language's calls once, the last ones too, when studied", async () => {
    expect.hasAssertions();

    const user = await userFixture();

    const items = [
      ...calledStages(1, ["done", "testedOut", "done", "skipped"]),
      ...calledStages(4, ["testedOut", "testedOut", "testedOut"]),
      ...calledStages(6, ["done", "done", "todo"]),
      ...calledStages(8, ["done", "done"]),
    ];

    const [language, course] = await Promise.all([
      goalFixture({ kind: "language", targetLanguage: "es", userId: user.id }),
      goalFixture({ userId: user.id }),
    ]);

    const plans = await Promise.all([
      planFixture({ goalId: language.id }),
      planFixture({ goalId: course.id }),
    ]);

    await Promise.all(
      plans.flatMap((plan) =>
        items.map((item, position) => planItemFixture({ ...item, planId: plan.id, position })),
      ),
    );

    await expectCounts(user.id, { ...EMPTY_COUNTS, finalStages: 1, stages: 2 });
  });

  it("reads only this learner's ledger even after referenced content is deleted", async () => {
    expect.hasAssertions();

    const [user, other, lesson] = await Promise.all([
      userFixture(),
      userFixture(),
      libraryLessonFixture(),
    ]);

    await Promise.all(
      [user, other].map((actor) =>
        Promise.all([
          learningEventFixture({
            contentIds: { lessonId: lesson.id },
            kind: "review",
            lessonKind: "capsule",
            userId: actor.id,
          }),
          learningEventFixture({
            contentIds: { lessonId: lesson.id },
            kind: "checkpoint",
            lessonKind: "finalBoss",
            userId: actor.id,
          }),
          dailyProgressFixtureMany([
            { date: new Date("2026-10-01T00:00:00Z"), lessonsCompleted: 1, userId: actor.id },
          ]),
        ]),
      ),
    );

    await db.delete(tables.lessons).where(eq(tables.lessons.id, lesson.id));

    await expectCounts(user.id, { capsulesOpened: 1, daysStudied: 1, finalStages: 1, stages: 1 });
  });
});
