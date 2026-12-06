import { prisma } from "@zoonk/db";
import { planChangeFixture } from "@zoonk/testing/fixtures/goals";
import { examBlueprintFixture } from "@zoonk/testing/fixtures/sources";
import { userFixture } from "@zoonk/testing/fixtures/users";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { mockSession } from "../_test-utils/mock-session";
import { getExamView } from "../exams/view/get-exam-view";
import { getRequestProgressDateContext } from "../progress/get-request-date-context";
import { getOnboarding } from "../view-models/onboarding/get-onboarding";
import { planLibraryFixture, unplannedGoalFixture } from "./_test-utils/plan-library";
import { createSetUpGoalPlan } from "./_test-utils/set-up-plan";
import { changeGoalPlan } from "./change-goal-plan";
import { getGoalPlan } from "./get-goal-plan";
import { getPlanTimeAdvice } from "./get-time-advice";

/** A Monday in 2020, before the learning events other tests write. */
const NOW = new Date("2020-09-28T12:00:00Z");
const TODAY = "2020-09-28";

const NOTICE_DAY = "2020-11-08";

const A_DAY_AHEAD_ZONE = "Pacific/Kiritimati";

const citation = { passage: "", sourceId: "notice" };

async function plannedExam({
  days = [NOTICE_DAY],
  details = {},
  targetDate = null,
}: {
  days?: string[];
  details?: Record<string, unknown>;
  targetDate?: string | null;
}) {
  const [user, blueprint, library] = await Promise.all([
    userFixture(),
    examBlueprintFixture({
      edition: {
        check: null,
        citations: [],
        dates: days.map((date) => ({
          citation,
          date,
          kind: "exam" as const,
          label: "Exam",
          startTime: null,
        })),
        noticeUrl: null,
        questionCount: null,
        sourceHash: null,
        timeZone: null,
        year: 2020,
      },
      structure: {
        formats: [],
        mock: {
          adaptive: false,
          citations: [],
          order: null,
          scoring: { description: "", method: "raw" },
          sections: [
            { day: 1, kind: "objective", minutes: 300, name: "Objective test", questions: 80 },
            { day: 2, kind: "objective", minutes: 240, name: "Written test", questions: 4 },
          ],
          timeLimitMinutes: null,
          totalQuestions: 84,
        },
        rules: [],
        subjects: [],
      },
    }),
    planLibraryFixture({ skills: [{ lessons: 1 }, { lessons: 1 }] }),
  ]);

  const { goal } = await unplannedGoalFixture({
    details: { examName: "Test Exam", ...details },
    examBlueprintId: blueprint.id,
    kind: "exam",
    settings: { startDate: TODAY },
    targetDate: targetDate ? new Date(`${targetDate}T00:00:00Z`) : null,
    timezone: "UTC",
    userId: user.id,
  });

  mockSession(user.id);
  await createSetUpGoalPlan({ goalId: goal.id, graph: library.graph });

  return goal;
}

async function readPlan(goalId: string) {
  const result = await getGoalPlan(goalId);

  if (result.status !== "ready") {
    throw new Error(`The plan isn't ready: ${result.status}`);
  }

  return result.plan;
}

async function readExam(goalId: string) {
  const result = await getExamView({ goalId, timeZone: "UTC" });

  if (result.status !== "ready") {
    throw new Error(`The exam view isn't ready: ${result.status}`);
  }

  return result.exam;
}

describe("the notice's day where the exam date shows", () => {
  beforeEach(() => {
    vi.useFakeTimers({ toFake: ["Date"] });
    vi.setSystemTime(NOW);

    vi.mocked(getRequestProgressDateContext).mockResolvedValue({
      currentDate: new Date(`${TODAY}T00:00:00Z`),
      currentInstant: NOW,
      timeZone: "UTC",
    });
  });

  afterEach(() => {
    vi.useRealTimers();
  });

  it("taking the notice's day answers its waiting proposal before the plan is built", async () => {
    const user = await userFixture();

    const { goal, plan } = await unplannedGoalFixture({
      kind: "exam",
      targetDate: new Date("2020-12-20T00:00:00Z"),
      timezone: "UTC",
      userId: user.id,
    });

    const proposal = await planChangeFixture({
      kind: "edited",
      payload: {
        operations: [{ estimated: false, kind: "setNoticeDate", targetDate: NOTICE_DAY }],
        source: "notice",
      },
      planId: plan.id,
      status: "proposed",
    });

    mockSession(user.id);

    await expect(
      changeGoalPlan({
        goalId: goal.id,
        input: { operations: [{ kind: "setTargetDate", targetDate: NOTICE_DAY }], timeZone: "UTC" },
      }),
    ).resolves.toStrictEqual({ change: null, status: "applied" });

    const [saved, waiting] = await Promise.all([
      prisma.goal.findUniqueOrThrow({ where: { id: goal.id } }),
      prisma.planChange.findUniqueOrThrow({ where: { id: proposal.id } }),
    ]);

    expect(saved.targetDate).toStrictEqual(new Date(`${NOTICE_DAY}T00:00:00Z`));
    expect(waiting.status).toBe("replaced");
  });

  it("is offered over the month the learner named, which the exam page says as a month, until she takes it", async () => {
    const goal = await plannedExam({ details: { examMonth: 12, examYear: 2020 } });

    const [plan, exam] = await Promise.all([readPlan(goal.id), readExam(goal.id)]);

    expect(plan.schedule).toMatchObject({
      noticeDay: { date: NOTICE_DAY, estimated: false },
      targetDate: "2020-12-01",
      targetDateNamedMonth: true,
    });

    await expect(getPlanTimeAdvice({ goalId: goal.id, input: {} })).resolves.toMatchObject({
      advice: { targetDate: "2020-12-01", targetDateNamedMonth: true },
    });

    expect(exam).toMatchObject({
      days: [{ date: "2020-12-01" }],
      namedMonth: true,
      noticeDay: { date: NOTICE_DAY, estimated: false },
    });

    expect(exam.format.map((day) => day.date)).toStrictEqual([null, null]);

    const waiting = await prisma.planChange.findMany({
      where: { plan: { goalId: goal.id }, status: "proposed" },
    });

    expect(waiting).toHaveLength(1);

    await expect(
      changeGoalPlan({
        goalId: goal.id,
        input: { operations: [{ kind: "setTargetDate", targetDate: NOTICE_DAY }], timeZone: "UTC" },
      }),
    ).resolves.toMatchObject({ status: "applied" });

    const [after, examAfter, question] = await Promise.all([
      readPlan(goal.id),
      readExam(goal.id),
      prisma.planChange.findUniqueOrThrow({ where: { id: waiting[0]?.id ?? "" } }),
    ]);

    expect(after.schedule).toMatchObject({
      noticeDay: null,
      targetDate: NOTICE_DAY,
      targetDateNamedMonth: false,
    });

    expect(examAfter).toMatchObject({ days: [{ date: NOTICE_DAY }], namedMonth: false });
    expect(examAfter.format.map((day) => day.date)).toStrictEqual([NOTICE_DAY, null]);
    expect(examAfter.noticeDay).toBeNull();
    expect(question.status).toBe("replaced");
  });

  it("asks onboarding for the date before the plan when the month it understood has no sitting", async () => {
    const goal = await plannedExam({
      days: ["2020-10-16", "2020-11-14", "2021-04-02", "2021-05-22"],
      details: { answered: ["level", "schedule", "buddy", "placement"] },
      targetDate: "2021-02-10",
    });

    const read = await getOnboarding({ goalId: goal.id });

    expect(read).toMatchObject({
      onboarding: {
        dateProblem: {
          closest: ["2020-11-14", "2021-04-02"],
          kind: "noSitting",
          month: "2021-02-01",
        },
        steps: ["targetDate", "plan"],
      },
    });
  });

  it("offers a passed date's next sitting only once it's after the learner's own today", async () => {
    const goal = await plannedExam({
      days: ["2020-09-29", "2020-11-14"],
      details: { answered: ["targetDate", "level", "schedule", "buddy", "placement"] },
      targetDate: "2020-09-20",
    });

    await prisma.goal.update({ data: { timezone: A_DAY_AHEAD_ZONE }, where: { id: goal.id } });

    await expect(getOnboarding({ goalId: goal.id })).resolves.toMatchObject({
      onboarding: { examDays: { days: ["2020-11-14"] } },
    });
  });
});
