import { db, eq, foundRow, tables } from "@zoonk/db";
import { goalFixture } from "@zoonk/testing/fixtures/goals";
import { learningEventFixture } from "@zoonk/testing/fixtures/learning-events";
import { examBlueprintFixture } from "@zoonk/testing/fixtures/sources";
import { userFixture } from "@zoonk/testing/fixtures/users";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { mockSession } from "../../_test-utils/mock-session";
import { blueprintStructure } from "../../library/exams/_test-utils/exam-structure";
import { EMPTY_BLUEPRINT_CONTENT } from "../../library/exams/empty-blueprint-content";
import { getPathGoalPreparation } from "../../preparation/get-goal-preparation";
import { CGU } from "../mocks/_test-utils/cgu-written";
import { getExamView } from "../view/get-exam-view";
import { examResultInputSchema } from "./exam-result-contract";
import { reportExamResult } from "./report-exam-result";

const EXAM_DAY = "2026-11-08";
const citation = { passage: "", sourceId: "notice" };

const edition = {
  ...EMPTY_BLUEPRINT_CONTENT.edition,
  dates: [{ citation, date: EXAM_DAY, kind: "exam", label: "Day 1", startTime: "13:30" }],
  questionCount: 180,
  timeZone: "America/Sao_Paulo",
  year: 2026,
};

const structure = blueprintStructure({
  mock: {
    scoring: { description: "Item response theory", method: "itemResponseTheory" },
    sections: [],
    totalQuestions: 180,
  },
  subjects: [
    { citation, name: "Mathematics and its Technologies", questions: 45, topics: [], weight: null },
  ],
});

async function examGoal(name = "ENEM") {
  const user = await userFixture();
  const blueprint = await examBlueprintFixture({ edition, name, structure });

  const goal = await goalFixture({
    examBlueprintId: blueprint.id,
    kind: "exam",
    targetDate: new Date(`${EXAM_DAY}T00:00:00Z`),
    timezone: "UTC",
    userId: user.id,
  });

  mockSession(user.id);
  return { blueprint, goal, user };
}

function irtMock({ goalId, theta, userId }: { goalId: string; theta: number; userId: string }) {
  return db
    .insert(tables.mockExams)
    .values({
      conditions: {
        fullLength: false,
        purpose: "practice",
        shape: { area: null, day: null, kind: "half" },
      },
      finishedAt: new Date("2026-10-20T12:00:00Z"),
      goalId,
      result: {
        areas: [],
        blank: 0,
        calibration: null,
        coherence: null,
        correct: 30,
        irt: { high: 700, low: 620, score: 660, se: 0.3, theta },
        minutesUsed: 100,
        net: null,
        plannedMinutes: 150,
        preparation: null,
        previous: null,
        scoring: "irt",
        topics: [],
        total: 45,
        unansweredAtTimeout: 0,
      },
      sectionStartedAt: new Date("2026-10-20T10:00:00Z"),
      status: "finished",
      userId,
    })
    .returning()
    .then(foundRow);
}

function accepts(scale: string, score: number): boolean {
  return examResultInputSchema.safeParse({ maxScore: null, passed: null, scale, score }).success;
}

describe("how did it go", () => {
  beforeEach(() => {
    vi.useFakeTimers({ toFake: ["Date"] });
  });

  afterEach(() => {
    vi.useRealTimers();
  });

  it("shows a shorter mock's objective range without combining it with writing", async () => {
    const { goal, user, blueprint } = await examGoal();

    await Promise.all([
      irtMock({ goalId: goal.id, theta: 1.6, userId: user.id }),
      db
        .update(tables.examBlueprints)
        .set({ structure: { ...CGU, mock: { ...CGU.mock, scoring: structure.mock.scoring } } })
        .where(eq(tables.examBlueprints.id, blueprint.id)),
    ]);

    const result = await getPathGoalPreparation(goal.id);
    const preparation = result.status === "ready" ? result.preparation : null;
    const estimate = preparation?.estimatedScore;

    expect(estimate?.scale).toBe("irt");

    expect(preparation?.writtenProjection).toMatchObject({
      combined: null,
      max: null,
      objective: { high: estimate?.high, low: estimate?.low },
      objectiveMax: 1000,
      objectiveSource: "short",
    });
  });

  it("waits for the exam, then stores the result with the estimate shown before", async () => {
    const { goal, user } = await examGoal();
    const input = { maxScore: null, passed: true, scale: "irt" as const, score: 702 };

    vi.setSystemTime(new Date("2026-11-01T12:00:00Z"));
    await irtMock({ goalId: goal.id, theta: 1.6, userId: user.id });

    await expect(reportExamResult({ goalId: goal.id, input })).resolves.toStrictEqual({
      status: "tooEarly",
    });

    vi.setSystemTime(new Date("2026-11-20T12:00:00Z"));

    await expect(reportExamResult({ goalId: goal.id, input })).resolves.toMatchObject({
      result: { passed: true, scale: "irt", score: 702 },
      status: "reported",
    });

    await reportExamResult({ goalId: goal.id, input });
    const stored = foundRow(await db.query.examResults.findFirst({ where: { goalId: goal.id } }));

    expect(stored).toMatchObject({ examName: "ENEM", mocksTaken: 1, score: 702 });
    expect(stored.estimateLow).toBeLessThan(stored.estimateHigh ?? 0);

    const view = await getExamView({ goalId: goal.id });

    expect(view).toMatchObject({
      exam: { result: { score: 702 }, scoring: { method: "irt" }, stage: "afterExam" },
      status: "ready",
    });
  });

  it("calibrates the exam's estimates once enough learners report, deleted accounts' included", async () => {
    const { blueprint, goal, user } = await examGoal();
    vi.setSystemTime(new Date("2026-10-25T12:00:00Z"));
    await irtMock({ goalId: goal.id, theta: 1.6, userId: user.id });

    const before = await getPathGoalPreparation(goal.id);
    const uncalibrated = before.status === "ready" ? before.preparation.estimatedScore : null;

    expect(uncalibrated).toMatchObject({ calibrated: false, mocks: 1, scale: "irt" });

    const others = await Promise.all(Array.from({ length: 3 }, () => userFixture()));
    const report = { estimateHigh: 640, estimateLow: 600, scale: "irt", score: 680 };

    await Promise.all([
      db
        .insert(tables.examResults)
        .values(
          others.map((other) => ({
            ...report,
            examBlueprintId: blueprint.id,
            examName: "ENEM",
            userId: other.id,
          })),
        ),
      db
        .insert(tables.anonymousExamResults)
        .values(
          Array.from({ length: 2 }, () => ({
            ...report,
            examBlueprintId: blueprint.id,
            reportedOn: new Date("2026-01-20T00:00:00Z"),
          })),
        ),
    ]);

    mockSession(user.id);
    const after = await getPathGoalPreparation(goal.id);
    const calibrated = after.status === "ready" ? after.preparation.estimatedScore : null;

    expect(calibrated).toMatchObject({ calibrated: true, scale: "irt" });
    expect(calibrated?.low).toBe((uncalibrated?.low ?? 0) + 60);
  });

  it("keeps the percent estimate as points for a score reported in points, and calibrates with it", async () => {
    const { blueprint, goal, user } = await examGoal();
    vi.setSystemTime(new Date("2026-11-20T12:00:00Z"));

    await Promise.all([
      learningEventFixture({
        correctAnswers: 30,
        endedAt: new Date("2026-10-20T12:00:00Z"),
        goalId: goal.id,
        incorrectAnswers: 10,
        kind: "mock",
        userId: user.id,
      }),
      db
        .insert(tables.mockExams)
        .values({
          conditions: {},
          finishedAt: new Date("2026-10-20T12:00:00Z"),
          goalId: goal.id,
          result: { correct: 30, total: 40 },
          sectionStartedAt: new Date("2026-10-20T10:00:00Z"),
          status: "finished",
          userId: user.id,
        }),
    ]);

    const input = { maxScore: 80, passed: true, scale: "points" as const, score: 64 };
    await reportExamResult({ goalId: goal.id, input });

    const stored = foundRow(await db.query.examResults.findFirst({ where: { goalId: goal.id } }));

    expect(stored).toMatchObject({ maxScore: 80, scale: "points", score: 64 });
    expect(stored.estimateLow).toBeLessThan(60);
    expect(stored.estimateHigh).toBeGreaterThan(60);
    expect(stored.estimateHigh).toBeLessThanOrEqual(80);

    const others = await Promise.all(Array.from({ length: 4 }, () => userFixture()));

    if (others.length > 0) {
      await db
        .insert(tables.examResults)
        .values(
          others.map((other) => ({
            estimateHigh: 64,
            estimateLow: 56,
            examBlueprintId: blueprint.id,
            examName: "ENEM",
            maxScore: 80,
            scale: "points",
            score: 72,
            userId: other.id,
          })),
        );
    }

    mockSession(user.id);
    const preparation = await getPathGoalPreparation(goal.id);
    const estimate = preparation.status === "ready" ? preparation.preparation.estimatedScore : null;

    expect(estimate).toMatchObject({ calibrated: true, scale: "percent" });
  });

  it("estimates the SAT on its own scale and keeps a reported SAT score with it", async () => {
    const { goal, user } = await examGoal("SAT");
    vi.setSystemTime(new Date("2026-11-20T12:00:00Z"));

    await Promise.all([
      irtMock({ goalId: goal.id, theta: 0.5, userId: user.id }),
      learningEventFixture({
        correctAnswers: 30,
        endedAt: new Date("2026-10-20T12:00:00Z"),
        goalId: goal.id,
        incorrectAnswers: 10,
        kind: "mock",
        userId: user.id,
      }),
    ]);

    const view = await getExamView({ goalId: goal.id });
    const exam = view.status === "ready" ? view.exam : null;

    expect(exam?.estimate).toMatchObject({ high: 1430, low: 1170, scale: "sat" });
    expect(exam?.scoring).toMatchObject({ method: "raw", scale: "sat" });

    await reportExamResult({
      goalId: goal.id,
      input: { maxScore: null, passed: null, scale: "sat", score: 1350 },
    });

    await expect(
      db.query.examResults.findFirst({ where: { goalId: goal.id } }).then(foundRow),
    ).resolves.toMatchObject({ estimateHigh: 1430, estimateLow: 1170, scale: "sat", score: 1350 });
  });

  it("only takes scores the exam's scale can report", () => {
    expect(accepts("sat", 1355)).toBe(false);
    expect(accepts("toefl", 95)).toBe(false);
    expect(accepts("toefl", 4.5)).toBe(true);
  });

  it("isn't for goals that aren't exams", async () => {
    const user = await userFixture();
    const goal = await goalFixture({ kind: "learn", userId: user.id });
    mockSession(user.id);

    await expect(
      reportExamResult({
        goalId: goal.id,
        input: { maxScore: null, passed: true, scale: null, score: null },
      }),
    ).resolves.toStrictEqual({ status: "notExam" });
  });
});
