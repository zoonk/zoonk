import { randomUUID } from "node:crypto";
import { prisma } from "@zoonk/db";
import { planItemFixture } from "@zoonk/testing/fixtures/goals";
import { learningEventFixture } from "@zoonk/testing/fixtures/learning-events";
import { userFixture } from "@zoonk/testing/fixtures/users";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { mockSession } from "../_test-utils/mock-session";
import { getBudgetForGoal, getDaySplit } from "../goals/daily-budget";
import { updateGoal } from "../goals/update-goal";
import { finishGoalPlacement } from "../learner/placement/finish-goal-placement";
import { getRequestProgressDateContext } from "../progress/get-request-date-context";
import { openStudyDay } from "../sessions/open-study-day";
import { answerOnboardingQuestion } from "../view-models/onboarding/answer-onboarding-question";
import { readEveryLearnersPace } from "./_test-utils/keep-pace-own";
import { noticeWaitFixture } from "./_test-utils/notice-landing";
import { planLibraryFixture, unplannedGoalFixture } from "./_test-utils/plan-library";
import { createSetUpGoalPlan } from "./_test-utils/set-up-plan";
import { changeGoalPlan } from "./change-goal-plan";
import { createGoalPlan } from "./create-goal-plan";
import { MAX_PICKABLE_DAILY_MINUTES } from "./daily-minutes";
import { decidePlanChange } from "./decide-plan-change";
import { getGoalPlan } from "./get-goal-plan";
import { findPlanTimeToCover, getPlanTimeAdvice } from "./get-time-advice";
import { endNoticeWait } from "./notice-wait";
import { runPlanSetupTask } from "./plan-setup";
import { parsePlanSettings } from "./planner/plan-state";
import { previewPlanChange } from "./preview-plan-change";
import { refreshPlanSuggestion } from "./refresh-plan-suggestion";
import { type PlanTimeAdviceInput } from "./time-advice-contract";

/** Before other tests' learning events, so their pace never changes these plans. */
const NOW = new Date("2020-09-28T12:00:00Z");
const EVERY_DAY = [0, 1, 2, 3, 4, 5, 6];
const WEEKDAYS = [1, 2, 3, 4, 5];
/** With `CLOSE_DATE`, lessons per topic that take more than four hours a day. */
const BIG_LESSONS = 90;
const CLOSE_DATE = new Date("2020-10-03T00:00:00Z");
/** With `BIG_LESSONS`, a date this goal fits by in up to four hours a day, but not with another goal beside it. */
const SHARED_DATE = new Date("2020-10-06T00:00:00Z");

const WEEKEND_SCHEDULES = [
  {
    dailyMinutes: 170,
    lighter: false,
    name: "weekend only",
    studyDays: [0, 6],
    weekendMinutes: 60,
  },
  {
    dailyMinutes: 200,
    lighter: true,
    name: "lighter Tuesday and weekends",
    studyDays: [0, 2, 6],
    weekendMinutes: 30,
  },
  {
    dailyMinutes: 115,
    lighter: false,
    name: "Monday and weekends",
    studyDays: [0, 1, 6],
    weekendMinutes: 30,
  },
  {
    dailyMinutes: 170,
    lighter: false,
    name: "rested first Monday",
    studyDays: [0, 3, 6],
    weekendMinutes: 30,
  },
];

async function setup(lessons = 6, dailyMinutes = 5) {
  const user = await userFixture();

  const library = await planLibraryFixture({ skills: [{ lessons }, { lessons }, { lessons }] });

  const { goal } = await unplannedGoalFixture({
    dailyMinutes,
    settings: { startDate: "2020-09-28" },
    targetDate: new Date("2020-10-09T00:00:00Z"),
    userId: user.id,
  });

  mockSession(user.id);

  vi.mocked(getRequestProgressDateContext).mockResolvedValue({
    currentDate: new Date("2020-09-28T00:00:00Z"),
    currentInstant: NOW,
    timeZone: "UTC",
  });

  return { goal, library, user };
}

async function readCoverage(goalId: string, studyDays: number[], week: PlanTimeAdviceInput = {}) {
  const result = await getPlanTimeAdvice({ goalId, input: { studyDays, ...week } });

  if (result.status !== "ready") {
    throw new Error(`Expected the time advice, got ${result.status}`);
  }

  return result.advice;
}

async function readAdvice(goalId: string, studyDays: number[], week: PlanTimeAdviceInput = {}) {
  const [coverage, found] = await Promise.all([
    readCoverage(goalId, studyDays, week),
    findPlanTimeToCover({ goalId, input: { studyDays, weekendMinutes: week.weekendMinutes } }),
  ]);

  if (found.status !== "ready") {
    throw new Error(`Expected the time that covers everything, got ${found.status}`);
  }

  return {
    ...coverage,
    recommendedMinutes: found.time.recommendedMinutes,
    suggested: found.time.suggested,
  };
}

async function readPlanTime(goalId: string) {
  const result = await findPlanTimeToCover({ goalId, input: {} });

  if (result.status !== "ready") {
    throw new Error(`Expected the time that covers everything, got ${result.status}`);
  }

  return result.time;
}

async function readSavedDates(goalId: string) {
  const plan = await prisma.plan.findUniqueOrThrow({ where: { goalId } });
  const settings = parsePlanSettings(plan.settings);

  return {
    funded: settings.mockFunding.map((entry) => entry.date),
    overflowing: settings.checkpointOverflow.map((entry) => entry.date),
  };
}

async function readFeasibility(goalId: string) {
  const result = await getGoalPlan(goalId);

  if (result.status !== "ready") {
    throw new Error(`Expected the plan, got ${result.status}`);
  }

  return result.plan.feasibility;
}

async function readSuggestedTime(goalId: string) {
  const result = await getGoalPlan(goalId);

  if (result.status !== "ready") {
    throw new Error(`Expected the plan, got ${result.status}`);
  }

  return result.plan.suggestedTime;
}

function change(
  goalId: string,
  operations: Parameters<typeof changeGoalPlan>[0]["input"]["operations"],
) {
  return changeGoalPlan({ goalId, input: { operations, timeZone: "UTC" } });
}

describe(getPlanTimeAdvice, () => {
  beforeEach(() => {
    vi.useFakeTimers({ toFake: ["Date"] });
    vi.setSystemTime(NOW);
  });

  afterEach(() => {
    vi.useRealTimers();
  });

  it("estimates an undated plan for the selected week without saving a deadline or schedule", async () => {
    const { goal, library } = await setup(18, 15);
    await prisma.goal.update({ data: { targetDate: null }, where: { id: goal.id } });
    await createSetUpGoalPlan({ goalId: goal.id, graph: library.graph });
    const before = await prisma.plan.findUniqueOrThrow({ where: { goalId: goal.id } });

    const ask = (input: PlanTimeAdviceInput) => getPlanTimeAdvice({ goalId: goal.id, input });

    const [short, long, weekdays, weekends] = await Promise.all([
      ask({ dailyMinutes: 15, studyDays: EVERY_DAY }),
      ask({ dailyMinutes: 30, studyDays: EVERY_DAY }),
      ask({ dailyMinutes: 15, studyDays: WEEKDAYS }),
      ask({ dailyMinutes: 15, studyDays: EVERY_DAY, weekendMinutes: 60 }),
    ]);

    if ([short, long, weekdays, weekends].some((result) => result.status !== "ready")) {
      throw new Error("Expected the time advice");
    }

    expect(short).toMatchObject({
      advice: { endDate: expect.any(String), ready: true, targetDate: null },
    });

    const end = (result: typeof short) =>
      result.status === "ready" ? (result.advice.endDate ?? "") : "";

    expect(Date.parse(end(long))).toBeLessThan(Date.parse(end(short)));
    expect(Date.parse(end(weekdays))).toBeGreaterThan(Date.parse(end(short)));
    expect(Date.parse(end(weekends))).toBeLessThan(Date.parse(end(short)));

    await expect(
      prisma.plan.findUniqueOrThrow({ where: { goalId: goal.id } }),
    ).resolves.toStrictEqual(before);

    await expect(prisma.goal.findUniqueOrThrow({ where: { id: goal.id } })).resolves.toMatchObject({
      dailyMinutes: 15,
      targetDate: null,
    });

    await expect(
      previewPlanChange({
        goalId: goal.id,
        input: { operations: [{ kind: "setDailyMinutes", minutes: 30 }], timeZone: "UTC" },
      }),
    ).resolves.toMatchObject({
      preview: {
        effect: {
          endDateAfter: end(long),
          endDateBefore: end(short),
          endPrecisionAfter: "month",
          endPrecisionBefore: "month",
        },
        finishDate: end(long),
        finishReason: null,
        precision: "month",
      },
      status: "ready",
    });

    await updateGoal({
      goalId: goal.id,
      input: { dailyMinutes: 30, studyDays: EVERY_DAY, timeZone: "UTC" },
    });

    const saved = await getGoalPlan(goal.id);

    expect(saved).toMatchObject({
      plan: { estimate: { endDate: end(long), finishReason: null, precision: "month" } },
      status: "ready",
    });

    expect(long).toMatchObject({ advice: { finishReason: null, precision: "month" } });
  });

  it("keeps the quoted finish when saving the same onboarding schedule", async () => {
    vi.setSystemTime(new Date("2026-11-28T14:00:00Z"));

    const [user, library] = await Promise.all([
      userFixture(),
      planLibraryFixture({
        skills: Array.from({ length: 5 }, (_, index) => ({
          builds: index === 0 ? undefined : index - 1,
          lessons: 0,
        })),
      }),
    ]);

    const { goal, plan } = await unplannedGoalFixture({
      dailyMinutes: 15,
      planRevealedAt: null,
      timezone: "UTC",
      userId: user.id,
    });

    mockSession(user.id);

    await prisma.plan.update({
      data: { graph: library.graph, phases: library.graph.phases },
      where: { id: plan.id },
    });

    await Promise.all(
      library.skills.map(({ id }, position) =>
        planItemFixture({ planId: plan.id, position, skillId: id }),
      ),
    );

    await expect(
      finishGoalPlacement({ goalId: goal.id, input: { fromScratch: false, timeZone: "UTC" } }),
    ).resolves.toMatchObject({ status: "ready" });

    await expect(
      answerOnboardingQuestion({ goalId: goal.id, input: { question: "placement" } }),
    ).resolves.toMatchObject({ status: "saved" });

    const schedule = { dailyMinutes: 15, studyDays: WEEKDAYS };
    const advice = await readCoverage(goal.id, WEEKDAYS, schedule);

    expect(advice.endDate).toBe("2026-12-01");

    await expect(
      answerOnboardingQuestion({
        goalId: goal.id,
        input: { ...schedule, question: "schedule", timeZone: "UTC" },
      }),
    ).resolves.toMatchObject({ status: "saved" });

    await expect(getGoalPlan(goal.id)).resolves.toMatchObject({
      plan: { estimate: { endDate: advice.endDate, precision: advice.precision } },
      status: "ready",
    });
  });

  it("has no finish date when an undated plan cannot schedule the whole curriculum", async () => {
    const { goal, library } = await setup(0, 5);
    await prisma.goal.update({ data: { targetDate: null }, where: { id: goal.id } });

    const large = {
      ...library.graph,
      skills: library.graph.skills.map((skill) => ({ ...skill, lessons: 600 })),
    };

    await createSetUpGoalPlan({ goalId: goal.id, graph: large });

    await expect(
      getPlanTimeAdvice({ goalId: goal.id, input: { dailyMinutes: 5, studyDays: [0] } }),
    ).resolves.toMatchObject({
      advice: { endDate: null, finishReason: "beyondHorizon", precision: null, ready: true },
      status: "ready",
    });

    await updateGoal({
      goalId: goal.id,
      input: { dailyMinutes: 5, studyDays: [0], timeZone: "UTC" },
    });

    await expect(getGoalPlan(goal.id)).resolves.toMatchObject({
      plan: {
        end: null,
        estimate: { endDate: null, finishReason: "beyondHorizon", precision: null },
        phases: expect.arrayContaining([expect.objectContaining({ endDate: null, later: true })]),
      },
      status: "ready",
    });
  });

  it("recommends the least fitting accepted time when more time adds an exam mock", async () => {
    const [user, library] = await Promise.all([
      userFixture(),
      planLibraryFixture({ skills: [{ area: "Math", lessons: 0, size: 11, weight: 1 }] }),
    ]);

    const { goal } = await unplannedGoalFixture({
      dailyMinutes: 60,
      examBlueprintId: null,
      kind: "exam",
      settings: { startDate: "2020-09-28" },
      targetDate: new Date("2020-10-16T00:00:00Z"),
      timezone: "UTC",
      userId: user.id,
    });

    mockSession(user.id);

    vi.mocked(getRequestProgressDateContext).mockResolvedValue({
      currentDate: new Date("2020-09-28T00:00:00Z"),
      currentInstant: NOW,
      timeZone: "UTC",
    });

    await createSetUpGoalPlan({ goalId: goal.id, graph: library.graph });

    const studyDays = [0];
    const advice = await readAdvice(goal.id, studyDays);

    const [preview50, preview65, preview55] = await Promise.all([
      readCoverage(goal.id, studyDays, { dailyMinutes: 50 }),
      readCoverage(goal.id, studyDays, { dailyMinutes: 65 }),
      readCoverage(goal.id, studyDays, { dailyMinutes: 55 }),
    ]);

    expect(preview50.coveredShare).toBe(1);
    expect(preview65.coveredShare).toBe(1);
    expect(preview55.coveredShare).toBe(0.36);

    const shortOfFitting = [
      { dailyMinutes: 5, funded: [], overflowing: ["2020-10-04", "2020-10-11"] },
      { dailyMinutes: 25, funded: [], overflowing: ["2020-10-11"] },
      { dailyMinutes: 55, funded: ["2020-10-11"], overflowing: [] },
    ];

    for (const { dailyMinutes, ...savedDates } of shortOfFitting) {
      // eslint-disable-next-line no-await-in-loop -- Each candidate reads the previous accepted state.
      const preview = await readAdvice(goal.id, studyDays, { dailyMinutes });

      expect(preview.coveredShare).toBeLessThan(1);

      // eslint-disable-next-line no-await-in-loop -- Acceptances mutate the same learner's plan.
      const accepted = await updateGoal({
        goalId: goal.id,
        input: { dailyMinutes, studyDays, timeZone: "UTC" },
      });

      expect(accepted.status).toBe("updated");

      // eslint-disable-next-line no-await-in-loop -- Read the persisted result before accepting another time.
      const saved = await readFeasibility(goal.id);

      expect(saved?.fits).toBe(false);
      expect(saved?.coveredShare).toBe(preview.coveredShare);

      // eslint-disable-next-line no-await-in-loop -- The time the Plan finds for the accepted week.
      const savedTime = await readPlanTime(goal.id);

      expect([preview.recommendedMinutes, savedTime.recommendedMinutes]).toStrictEqual([50, 50]);
      // eslint-disable-next-line no-await-in-loop -- What the accepted time funds and overflows.
      await expect(readSavedDates(goal.id)).resolves.toStrictEqual(savedDates);
    }

    await expect(
      updateGoal({ goalId: goal.id, input: { dailyMinutes: 65, studyDays, timeZone: "UTC" } }),
    ).resolves.toMatchObject({ status: "updated" });

    await expect(readFeasibility(goal.id)).resolves.toMatchObject({ coveredShare: 1, fits: true });
    await expect(readPlanTime(goal.id)).resolves.toMatchObject({ recommendedMinutes: 50 });

    await expect(readSavedDates(goal.id)).resolves.toMatchObject({ funded: ["2020-10-11"] });

    const withAnotherMock = await updateGoal({
      goalId: goal.id,
      input: { dailyMinutes: 55, studyDays, timeZone: "UTC" },
    });

    expect(withAnotherMock.status).toBe("updated");

    const saved55 = await readFeasibility(goal.id);
    const time55 = await readPlanTime(goal.id);

    expect(saved55?.fits).toBe(false);
    expect(saved55?.coveredShare).toBe(preview55.coveredShare);

    await expect(readSavedDates(goal.id)).resolves.toMatchObject({ funded: ["2020-10-11"] });

    const accepted = await updateGoal({
      goalId: goal.id,
      input: { dailyMinutes: 50, studyDays, timeZone: "UTC" },
    });

    expect(accepted.status).toBe("updated");
    await expect(readSavedDates(goal.id)).resolves.toMatchObject({ funded: ["2020-10-11"] });

    const plan = await getGoalPlan(goal.id);

    expect(plan).toMatchObject({
      plan: {
        feasibility: { coveredShare: 1, fits: true },
        schedule: { dailyMinutes: 50, weekdayMinutes: [50, 0, 0, 0, 0, 0, 0] },
      },
      status: "ready",
    });

    const planTime = await readPlanTime(goal.id);

    expect([
      advice.recommendedMinutes,
      time55.recommendedMinutes,
      planTime.recommendedMinutes,
    ]).toStrictEqual([50, 50, 50]);
  });

  it("recommends the time the plan then shows, and that time covers the whole goal", async () => {
    const { goal, library } = await setup();
    await createSetUpGoalPlan({ goalId: goal.id, graph: library.graph });

    const advice = await readAdvice(goal.id, EVERY_DAY);

    expect(advice).toMatchObject({ measure: "goal", ready: true, targetDate: "2020-10-09" });
    expect(advice.recommendedMinutes).toBeGreaterThan(goal.dailyMinutes);

    await expect(readPlanTime(goal.id)).resolves.toMatchObject({
      pastDate: false,
      recommendedMinutes: advice.recommendedMinutes,
      suggested: { kind: "everything", minutes: advice.recommendedMinutes },
    });

    await change(goal.id, [{ kind: "setDailyMinutes", minutes: advice.recommendedMinutes ?? 0 }]);

    await expect(readFeasibility(goal.id)).resolves.toMatchObject({ coveredShare: 1 });

    await expect(readPlanTime(goal.id)).resolves.toMatchObject({
      recommendedMinutes: advice.recommendedMinutes,
    });
  });

  it("carries the time it suggests on the plan while the learner's own time is below it", async () => {
    const { goal, library } = await setup(12);
    await createSetUpGoalPlan({ goalId: goal.id, graph: library.graph });

    const { suggested } = await readPlanTime(goal.id);
    const minutes = suggested?.minutes ?? 0;

    expect(minutes - 5).toBeGreaterThan(goal.dailyMinutes);

    await refreshPlanSuggestion({ goalId: goal.id, userId: goal.userId });

    await expect(readSuggestedTime(goal.id)).resolves.toStrictEqual({
      kind: "everything",
      minutes,
    });

    await expect(
      change(goal.id, [{ kind: "setDailyMinutes", minutes: minutes - 5 }]),
    ).resolves.toMatchObject({ status: "applied" });

    await expect(readSuggestedTime(goal.id)).resolves.toBeNull();

    await refreshPlanSuggestion({ goalId: goal.id, userId: goal.userId });

    await expect(readSuggestedTime(goal.id)).resolves.toStrictEqual({
      kind: "everything",
      minutes,
    });

    const applied = await change(goal.id, [{ kind: "setDailyMinutes", minutes }]);

    if (applied.status !== "applied" || !applied.change) {
      throw new Error(`Expected an applied change, got ${applied.status}`);
    }

    expect(applied.change.canUndo).toBe(true);
    await expect(readSuggestedTime(goal.id)).resolves.toBeNull();

    await expect(
      decidePlanChange({
        changeId: applied.change.id,
        goalId: goal.id,
        input: { status: "undone", timeZone: "UTC" },
      }),
    ).resolves.toMatchObject({ status: "updated" });

    await expect(readSuggestedTime(goal.id)).resolves.toBeNull();

    await expect(
      prisma.followUp.findMany({
        where: { key: goal.id, kind: "refreshPlanSuggestion", userId: goal.userId },
      }),
    ).resolves.toHaveLength(1);

    await refreshPlanSuggestion({ goalId: goal.id, userId: goal.userId });

    await expect(readSuggestedTime(goal.id)).resolves.toStrictEqual({
      kind: "everything",
      minutes,
    });
  });

  it("suggests on the plan the time the time question suggests once today's lessons are shown", async () => {
    const { goal, library } = await setup(24);
    await prisma.goal.update({ data: { targetDate: CLOSE_DATE }, where: { id: goal.id } });
    await createSetUpGoalPlan({ goalId: goal.id, graph: library.graph });

    await expect(
      openStudyDay({ goalId: goal.id, shownDate: "2020-09-28", timeZone: "UTC" }),
    ).resolves.toMatchObject({ status: "opened" });

    await refreshPlanSuggestion({ goalId: goal.id, userId: goal.userId });

    const { suggested } = await readPlanTime(goal.id);

    await expect(readSuggestedTime(goal.id)).resolves.toStrictEqual({
      kind: suggested?.kind,
      minutes: suggested?.minutes,
    });

    await change(goal.id, [{ kind: "setDailyMinutes", minutes: suggested?.minutes ?? 0 }]);

    await expect(readFeasibility(goal.id)).resolves.toMatchObject({ fits: true });
  });

  it("suggests four hours on the plan, and no more, when everything takes longer", async () => {
    const { goal, library } = await setup(BIG_LESSONS, 60);
    await prisma.goal.update({ data: { targetDate: CLOSE_DATE }, where: { id: goal.id } });
    await createSetUpGoalPlan({ goalId: goal.id, graph: library.graph });

    await expect(readPlanTime(goal.id)).resolves.toMatchObject({
      suggested: { kind: "focus", minutes: 240 },
    });

    await refreshPlanSuggestion({ goalId: goal.id, userId: goal.userId });

    await expect(readSuggestedTime(goal.id)).resolves.toStrictEqual({
      kind: "focus",
      minutes: 240,
    });

    await change(goal.id, [{ kind: "setDailyMinutes", minutes: 300 }]);

    await expect(readSuggestedTime(goal.id)).resolves.toBeNull();
  });

  it("suggests at most four hours for the day goals typed together share", async () => {
    const { goal, library, user } = await setup(BIG_LESSONS);
    const onboardingId = randomUUID();

    await prisma.goal.update({
      data: { details: { onboardingId }, targetDate: SHARED_DATE },
      where: { id: goal.id },
    });

    await unplannedGoalFixture({
      createdAt: new Date(NOW.getTime() + 1000),
      details: { onboardingId },
      userId: user.id,
    });

    await createSetUpGoalPlan({ goalId: goal.id, graph: library.graph });
    const ownTime = await readPlanTime(goal.id);
    const own = ownTime.recommendedMinutes ?? 0;

    expect(own).toBeLessThanOrEqual(240);
    expect(getBudgetForGoal({ count: 2, minutes: own, place: 0 })).toBeGreaterThan(240);

    const asked = await readAdvice(goal.id, EVERY_DAY);

    expect(asked.suggested).toMatchObject({
      kind: "focus",
      minutes: 240,
      split: getDaySplit({ budget: 240, count: 2, place: 0 }),
    });
  });

  it("fits the selected curriculum at the suggested time after skipping a subject", async () => {
    const [user, library] = await Promise.all([
      userFixture(),
      planLibraryFixture({
        skills: [
          { area: "Math", lessons: 6, weight: 1 },
          { area: "Biology", lessons: 6, weight: 1 },
        ],
      }),
    ]);

    const { goal } = await unplannedGoalFixture({
      dailyMinutes: 5,
      examBlueprintId: null,
      kind: "exam",
      settings: { startDate: "2020-09-28" },
      targetDate: new Date("2020-10-09T00:00:00Z"),
      timezone: "UTC",
      userId: user.id,
    });

    mockSession(user.id);

    vi.mocked(getRequestProgressDateContext).mockResolvedValue({
      currentDate: new Date("2020-09-28T00:00:00Z"),
      currentInstant: NOW,
      timeZone: "UTC",
    });

    await createSetUpGoalPlan({ goalId: goal.id, graph: library.graph });

    await expect(
      change(goal.id, [{ areas: ["Biology"], kind: "skipAreas" }]),
    ).resolves.toMatchObject({ status: "applied" });

    const { recommendedMinutes, suggested } = await readPlanTime(goal.id);

    expect(suggested).toMatchObject({
      coveredShare: 1,
      everyTopic: true,
      kind: "everything",
      minutes: recommendedMinutes,
    });

    const result = await getPlanTimeAdvice({
      goalId: goal.id,
      input: { dailyMinutes: suggested?.minutes },
    });

    expect(result).toMatchObject({ advice: { coveredShare: 1, ready: true }, status: "ready" });
  });

  it.each([
    { name: "the main goal", place: 0 },
    { name: "a goal typed after the main one", place: 1 },
  ])(
    "answers the time question for $name in the day goals typed together share, as saving splits it",
    async ({ place }) => {
      const { goal, library, user } = await setup();
      const onboardingId = randomUUID();

      await prisma.goal.update({ data: { details: { onboardingId } }, where: { id: goal.id } });

      const { goal: other } = await unplannedGoalFixture({
        createdAt: new Date(NOW.getTime() + (place === 0 ? 1000 : -1000)),
        details: { onboardingId },
        userId: user.id,
      });

      await createSetUpGoalPlan({ goalId: goal.id, graph: library.graph });
      const ownTime = await readPlanTime(goal.id);
      const own = ownTime.recommendedMinutes ?? 0;
      const asked = await readAdvice(goal.id, EVERY_DAY);
      const day = asked.recommendedMinutes ?? 0;

      const split = { mine: own, others: 1, rest: day - own };

      expect(day).toBe(getBudgetForGoal({ count: 2, minutes: own, place }));

      expect(asked.suggested).toStrictEqual({
        coveredShare: 1,
        everyTopic: true,
        kind: "everything",
        minutes: day,
        split,
      });

      const [ownAsDay, wholeDay] = await Promise.all([
        readCoverage(goal.id, EVERY_DAY, { dailyMinutes: own }),
        readCoverage(goal.id, EVERY_DAY, { dailyMinutes: day }),
      ]);

      expect(ownAsDay.coveredShare).toBeLessThan(1);
      expect(wholeDay.coveredShare).toBe(1);

      await answerOnboardingQuestion({
        goalId: goal.id,
        input: { dailyMinutes: day, question: "schedule", timeZone: "UTC" },
      });

      const saved = await prisma.goal.findMany({
        select: { dailyMinutes: true, id: true },
        where: { id: { in: [goal.id, other.id] } },
      });

      expect(new Map(saved.map((row) => [row.id, row.dailyMinutes]))).toStrictEqual(
        new Map([
          [goal.id, own],
          [other.id, day - own],
        ]),
      );

      await expect(readFeasibility(goal.id)).resolves.toMatchObject({ coveredShare: 1 });
    },
  );

  it("says what the time the learner looks at covers, without changing the time recommended", async () => {
    const { goal, library } = await setup();
    await createSetUpGoalPlan({ goalId: goal.id, graph: library.graph });

    const advice = await readAdvice(goal.id, EVERY_DAY);
    const recommended = advice.recommendedMinutes ?? 0;
    const between = Math.max(10, recommended - 5);

    const [some, all] = await Promise.all([
      readAdvice(goal.id, EVERY_DAY, { dailyMinutes: between }),
      readAdvice(goal.id, EVERY_DAY, { dailyMinutes: recommended }),
    ]);

    expect(advice.coveredShare).toBeGreaterThan(0);
    expect(advice.coveredShare).toBeLessThan(1);
    expect(some.coveredShare).toBeGreaterThan(advice.coveredShare ?? 1);
    expect(all.coveredShare).toBe(1);

    expect([some.recommendedMinutes, all.recommendedMinutes]).toStrictEqual([
      recommended,
      recommended,
    ]);

    await change(goal.id, [{ kind: "setDailyMinutes", minutes: between }]);

    await expect(readFeasibility(goal.id)).resolves.toMatchObject({
      coveredShare: some.coveredShare,
    });
  });

  it("on fewer study days recommends more a day: the number the plan shows once they're set", async () => {
    const { goal, library } = await setup();
    await createSetUpGoalPlan({ goalId: goal.id, graph: library.graph });

    const [everyDay, weekdays] = await Promise.all([
      readAdvice(goal.id, EVERY_DAY),
      readAdvice(goal.id, WEEKDAYS),
    ]);

    expect(weekdays.recommendedMinutes).toBeGreaterThan(everyDay.recommendedMinutes ?? 0);

    await change(goal.id, [{ kind: "setWeekdayMinutes", minutes: 0, weekdays: [0, 6] }]);

    await expect(readPlanTime(goal.id)).resolves.toMatchObject({
      recommendedMinutes: weekdays.recommendedMinutes,
    });
  });

  it("counts the weekend's own time: the number the plan shows once the week is set", async () => {
    const { goal, library } = await setup(18);
    await createSetUpGoalPlan({ goalId: goal.id, graph: library.graph });

    const [everyDay, withWeekend] = await Promise.all([
      readAdvice(goal.id, EVERY_DAY),
      readAdvice(goal.id, EVERY_DAY, { weekendMinutes: 60 }),
    ]);

    expect(withWeekend.recommendedMinutes).toBeLessThan(everyDay.recommendedMinutes ?? 0);

    await change(goal.id, [
      { kind: "setDailyMinutes", minutes: 10 },
      { kind: "setWeekdayMinutes", minutes: 60, weekdays: [0, 6] },
    ]);

    await expect(readPlanTime(goal.id)).resolves.toMatchObject({
      recommendedMinutes: withWeekend.recommendedMinutes,
    });

    await change(goal.id, [
      { kind: "setDailyMinutes", minutes: withWeekend.recommendedMinutes ?? 0 },
    ]);

    const plan = await getGoalPlan(goal.id);

    expect(plan.status === "ready" && plan.plan.schedule.weekdayMinutes).toStrictEqual([
      60,
      ...WEEKDAYS.map(() => withWeekend.recommendedMinutes),
      60,
    ]);

    await expect(readFeasibility(goal.id)).resolves.toMatchObject({ coveredShare: 1 });
  });

  it("measures a new daily time with the saved weekend time, as applying it does", async () => {
    const { goal, library } = await setup(18);
    await createSetUpGoalPlan({ goalId: goal.id, graph: library.graph });

    await change(goal.id, [
      { kind: "setDailyMinutes", minutes: 10 },
      { kind: "setWeekdayMinutes", minutes: 30, weekdays: [0, 6] },
    ]);

    const advice = await getPlanTimeAdvice({ goalId: goal.id, input: { dailyMinutes: 20 } });

    await change(goal.id, [{ kind: "setDailyMinutes", minutes: 20 }]);

    const feasibility = await readFeasibility(goal.id);

    if (!feasibility) {
      throw new Error("Expected plan feasibility");
    }

    expect(advice).toMatchObject({
      advice: { coveredShare: feasibility.coveredShare, ready: true },
      status: "ready",
    });
  });

  it("keeps lighter weekdays when recommending time with an unchanged weekend override", async () => {
    const { goal, library } = await setup(31, 60);
    await createSetUpGoalPlan({ goalId: goal.id, graph: library.graph });

    await change(goal.id, [
      { kind: "setWeekdayMinutes", minutes: 30, weekdays: [0, 6] },
      { kind: "setWeekdayMinutes", minutes: 5, weekdays: [2] },
    ]);

    const [plain, explicit] = await Promise.all([
      readAdvice(goal.id, EVERY_DAY),
      readAdvice(goal.id, EVERY_DAY, { weekendMinutes: 30 }),
    ]);

    expect(explicit.recommendedMinutes).toBe(plain.recommendedMinutes);
    expect(explicit.recommendedMinutes).toBeGreaterThan(60);

    const recommended = explicit.recommendedMinutes;

    if (recommended === null) {
      throw new Error("Expected a daily-time recommendation");
    }

    const picked = await readCoverage(goal.id, EVERY_DAY, {
      dailyMinutes: recommended,
      weekendMinutes: 30,
    });

    await change(goal.id, [{ kind: "setDailyMinutes", minutes: recommended }]);

    const feasibility = await readFeasibility(goal.id);

    expect(picked.coveredShare).toBe(1);

    expect(feasibility).toMatchObject({ coveredShare: picked.coveredShare, fits: true });
    await expect(readPlanTime(goal.id)).resolves.toMatchObject({ recommendedMinutes: recommended });
  });

  it.each(WEEKEND_SCHEDULES)(
    "matches updateGoal's saved coverage for $name",
    async ({ dailyMinutes, lighter, studyDays, weekendMinutes }) => {
      const { goal, library } = await setup(12, 60);
      await createSetUpGoalPlan({ goalId: goal.id, graph: library.graph });

      if (lighter) {
        await change(goal.id, [
          { kind: "setWeekdayMinutes", minutes: 30, weekdays: [0, 6] },
          { kind: "setWeekdayMinutes", minutes: 5, weekdays: [2] },
        ]);
      }

      const input = { dailyMinutes, studyDays, weekendMinutes };
      const picked = await readCoverage(goal.id, studyDays, input);
      const result = await updateGoal({ goalId: goal.id, input: { ...input, timeZone: "UTC" } });

      expect(result.status).toBe("updated");

      const saved = await prisma.goal.findUniqueOrThrow({ where: { id: goal.id } });

      expect(saved.dailyMinutes).toBe(weekendMinutes);

      await expect(readFeasibility(goal.id)).resolves.toMatchObject({
        coveredShare: picked.coveredShare,
      });
    },
  );

  it.each(WEEKEND_SCHEDULES)(
    "matches saved coverage at the fitting time or the picker limit for $name",
    async ({ lighter, studyDays, weekendMinutes }) => {
      const { goal, library } = await setup(12, 60);
      await createSetUpGoalPlan({ goalId: goal.id, graph: library.graph });

      if (lighter) {
        await change(goal.id, [
          { kind: "setWeekdayMinutes", minutes: 30, weekdays: [0, 6] },
          { kind: "setWeekdayMinutes", minutes: 5, weekdays: [2] },
        ]);
      }

      const input = { studyDays, weekendMinutes };
      const advice = await readAdvice(goal.id, studyDays, input);

      const minutes = Math.min(
        advice.recommendedMinutes ?? goal.dailyMinutes,
        MAX_PICKABLE_DAILY_MINUTES,
      );

      const picked = await readCoverage(goal.id, studyDays, { ...input, dailyMinutes: minutes });

      expect((advice.recommendedMinutes ?? 0) > MAX_PICKABLE_DAILY_MINUTES).toBe(lighter);

      const result = await updateGoal({
        goalId: goal.id,
        input: { ...input, dailyMinutes: minutes, timeZone: "UTC" },
      });

      expect(result.status).toBe("updated");

      await expect(readFeasibility(goal.id)).resolves.toMatchObject({
        coveredShare: picked.coveredShare,
        fits: advice.recommendedMinutes === minutes,
      });
    },
  );

  it("offers no daily-time increase when weekend-only candidates save the same schedule", async () => {
    const { goal, library } = await setup(16, 60);
    await createSetUpGoalPlan({ goalId: goal.id, graph: library.graph });

    const input = { studyDays: [0, 6], weekendMinutes: 60 };

    const [least, most] = await Promise.all([
      readAdvice(goal.id, input.studyDays, { ...input, dailyMinutes: 5 }),
      readAdvice(goal.id, input.studyDays, { ...input, dailyMinutes: 240 }),
    ]);

    expect(least).toMatchObject({ coveredShare: 0.83, recommendedMinutes: null });
    expect(most).toStrictEqual(least);

    await expect(
      updateGoal({ goalId: goal.id, input: { ...input, timeZone: "UTC" } }),
    ).resolves.toMatchObject({ status: "updated" });

    await expect(readFeasibility(goal.id)).resolves.toMatchObject({
      coveredShare: least.coveredShare,
    });
  });

  it("recommends more than 4 hours on weekdays when the weekend's 4 hours don't cover it", async () => {
    const { goal, library } = await setup(70, 60);
    await createSetUpGoalPlan({ goalId: goal.id, graph: library.graph });

    const input = { dailyMinutes: 5, studyDays: [0, 1, 6], weekendMinutes: 240 };
    const advice = await readAdvice(goal.id, input.studyDays, input);

    expect(advice.recommendedMinutes).toBeGreaterThan(240);

    const result = await updateGoal({
      goalId: goal.id,
      input: { ...input, dailyMinutes: advice.recommendedMinutes ?? 0, timeZone: "UTC" },
    });

    expect(result.status).toBe("updated");
    await expect(readFeasibility(goal.id)).resolves.toMatchObject({ coveredShare: 1, fits: true });
  });

  it("can preview and accept replacing all saved study days", async () => {
    const { goal, library } = await setup(12, 60);
    await createSetUpGoalPlan({ goalId: goal.id, graph: library.graph });

    await updateGoal({
      goalId: goal.id,
      input: { studyDays: [0, 6], timeZone: "UTC", weekendMinutes: 60 },
    });

    const input = { dailyMinutes: 20, studyDays: WEEKDAYS };
    const picked = await readCoverage(goal.id, WEEKDAYS, input);
    const result = await updateGoal({ goalId: goal.id, input: { ...input, timeZone: "UTC" } });

    expect(result.status).toBe("updated");

    await expect(readFeasibility(goal.id)).resolves.toMatchObject({
      coveredShare: picked.coveredShare,
    });
  });

  it("keeps the number however other learners' lessons went since", async () => {
    const { goal, library } = await setup();
    await createSetUpGoalPlan({ goalId: goal.id, graph: library.graph });

    const before = await readAdvice(goal.id, EVERY_DAY);
    readEveryLearnersPace();
    const other = await userFixture();

    // Other learners' slower lessons, removed after so no other test's plan reads them.
    await Promise.all(
      Array.from({ length: 24 }, (_, index) =>
        learningEventFixture({
          contentIds: { lessonId: library.lessons[index % library.lessons.length]?.id },
          endedAt: new Date("2020-09-27T12:00:00Z"),
          seconds: 360,
          userId: other.id,
        }),
      ),
    );

    try {
      await expect(readAdvice(goal.id, EVERY_DAY)).resolves.toStrictEqual(before);

      await change(goal.id, [{ kind: "setDailyMinutes", minutes: 6 }]);

      await expect(readPlanTime(goal.id)).resolves.toMatchObject({
        recommendedMinutes: before.recommendedMinutes,
      });

      await change(goal.id, [{ kind: "setDailyMinutes", minutes: before.recommendedMinutes ?? 0 }]);

      await expect(readFeasibility(goal.id)).resolves.toMatchObject({ coveredShare: 1 });

      await expect(readPlanTime(goal.id)).resolves.toMatchObject({
        recommendedMinutes: before.recommendedMinutes,
      });
    } finally {
      await prisma.learningEvent.deleteMany({ where: { userId: other.id } });
    }
  });

  it("says when studying everything ends for an exam, only once that plan holds all of it", async () => {
    const [user, library] = await Promise.all([
      userFixture(),
      planLibraryFixture({ skills: [{ area: "Math", lessons: 0, size: 600, weight: 1 }] }),
    ]);

    const { goal } = await unplannedGoalFixture({
      dailyMinutes: 60,
      examBlueprintId: null,
      kind: "exam",
      settings: { startDate: "2020-09-28" },
      targetDate: new Date("2020-10-16T00:00:00Z"),
      timezone: "UTC",
      userId: user.id,
    });

    mockSession(user.id);

    vi.mocked(getRequestProgressDateContext).mockResolvedValue({
      currentDate: new Date("2020-09-28T00:00:00Z"),
      currentInstant: NOW,
      timeZone: "UTC",
    });

    await createSetUpGoalPlan({ goalId: goal.id, graph: library.graph });

    const ask = (input: PlanTimeAdviceInput) => getPlanTimeAdvice({ goalId: goal.id, input });

    const [own, everything, sundays, wholeDays] = await Promise.all([
      ask({ dailyMinutes: 60, studyDays: EVERY_DAY }),
      ask({ dailyMinutes: 60, fullCourse: true, studyDays: EVERY_DAY }),
      ask({ dailyMinutes: 5, fullCourse: true, studyDays: [0] }),
      ask({ dailyMinutes: 1440, fullCourse: true, studyDays: EVERY_DAY }),
    ]);

    if (
      own.status !== "ready" ||
      everything.status !== "ready" ||
      sundays.status !== "ready" ||
      wholeDays.status !== "ready"
    ) {
      throw new Error("Expected the time advice");
    }

    expect(own.advice).toMatchObject({ fullCourseEndDate: null, ready: true });
    expect(own.advice.coveredShare).toBeLessThan(1);

    expect(everything.advice.coveredShare).toBe(own.advice.coveredShare);
    expect(everything.advice.fullCourseEndDate).toMatch(/^\d{4}-\d{2}-\d{2}$/u);
    expect(everything.advice.precision).toBe("month");
    expect((everything.advice.fullCourseEndDate ?? "") > "2020-10-16").toBe(true);

    expect(sundays.advice).toMatchObject({ fullCourseEndDate: null, ready: true });
    expect(wholeDays.advice).toMatchObject({ coveredShare: 1, fullCourseEndDate: null });
  });

  it("says on the Plan when studying everything ends, only while its plan holds all of it", async () => {
    const [user, library] = await Promise.all([
      userFixture(),
      planLibraryFixture({ skills: [{ area: "Math", lessons: 0, size: 600, weight: 1 }] }),
    ]);

    const { goal } = await unplannedGoalFixture({
      dailyMinutes: 60,
      examBlueprintId: null,
      kind: "exam",
      settings: { startDate: "2020-09-28" },
      targetDate: new Date("2020-10-16T00:00:00Z"),
      timezone: "UTC",
      userId: user.id,
    });

    mockSession(user.id);

    vi.mocked(getRequestProgressDateContext).mockResolvedValue({
      currentDate: new Date("2020-09-28T00:00:00Z"),
      currentInstant: NOW,
      timeZone: "UTC",
    });

    await createSetUpGoalPlan({ goalId: goal.id, graph: library.graph });

    const readEstimate = async () => {
      const result = await getGoalPlan(goal.id);

      if (result.status !== "ready") {
        throw new Error(`Expected the plan, got ${result.status}`);
      }

      return result.plan.estimate;
    };

    await expect(readEstimate()).resolves.toMatchObject({ fullCourseEndDate: null });

    await expect(
      change(goal.id, [{ fullCourse: true, kind: "setFullCourse" }]),
    ).resolves.toMatchObject({ status: "applied" });

    const everything = await readEstimate();

    expect(everything.fullCourseEndDate).toBe(everything.endDate);
    expect(everything.precision).toBe("month");
    expect((everything.fullCourseEndDate ?? "") > "2020-10-16").toBe(true);

    await expect(
      updateGoal({ goalId: goal.id, input: { dailyMinutes: 5, studyDays: [0], timeZone: "UTC" } }),
    ).resolves.toMatchObject({ status: "updated" });

    const sundays = await readEstimate();

    expect(sundays.endDate).not.toBeNull();
    expect(sundays.fullCourseEndDate).toBeNull();

    await expect(
      updateGoal({
        goalId: goal.id,
        input: { dailyMinutes: 1440, studyDays: EVERY_DAY, timeZone: "UTC" },
      }),
    ).resolves.toMatchObject({ status: "updated" });

    const wholeDays = await readEstimate();

    expect((wholeDays.endDate ?? "") <= "2020-10-16").toBe(true);
    expect(wholeDays.fullCourseEndDate).toBeNull();
  });

  it("says the plan isn't ready while it's being built", async () => {
    const { goal } = await setup();

    await expect(readAdvice(goal.id, EVERY_DAY)).resolves.toStrictEqual({
      coveredShare: null,
      endDate: null,
      finishReason: null,
      focusSubjects: [],
      fullCourseEndDate: null,
      measure: "goal",
      numbers: null,
      precision: null,
      readingNotice: false,
      ready: false,
      recommendedMinutes: null,
      suggested: null,
      targetDate: null,
      targetDateNamedMonth: false,
    });
  });

  it("waits for the placement the learner ended before the plan existed, then recommends the plan's time", async () => {
    const { goal, library } = await setup();
    await createGoalPlan({ goalId: goal.id, graph: library.graph });

    await expect(readAdvice(goal.id, EVERY_DAY)).resolves.toMatchObject({
      ready: false,
      recommendedMinutes: null,
    });

    await runPlanSetupTask({ goalId: goal.id, task: "placement" });

    const advice = await readAdvice(goal.id, EVERY_DAY);

    expect(advice).toMatchObject({ ready: true });

    await expect(readPlanTime(goal.id)).resolves.toMatchObject({
      recommendedMinutes: advice.recommendedMinutes,
    });
  });

  it("waits while the plan waits for its exam's notice reading, then recommends the plan's time", async () => {
    const { goal, library } = await setup();
    await createSetUpGoalPlan({ goalId: goal.id, graph: library.graph, waitsForNotice: true });

    await expect(readAdvice(goal.id, EVERY_DAY)).resolves.toMatchObject({
      readingNotice: true,
      ready: false,
      recommendedMinutes: null,
    });

    await endNoticeWait(goal.id);

    const advice = await readAdvice(goal.id, EVERY_DAY);

    expect(advice).toMatchObject({ readingNotice: false, ready: true });

    await expect(readPlanTime(goal.id)).resolves.toMatchObject({
      recommendedMinutes: advice.recommendedMinutes,
    });
  });

  it("recommends the plan's time once its wait for the notice runs out without a reading", async () => {
    const { goal, library } = await setup();
    await createSetUpGoalPlan({ goalId: goal.id, graph: library.graph });
    await noticeWaitFixture({ goalId: goal.id, now: new Date(NOW.getTime() - 7 * 60_000) });

    const advice = await readAdvice(goal.id, EVERY_DAY);

    expect(advice).toMatchObject({ readingNotice: false, ready: true });

    await expect(readPlanTime(goal.id)).resolves.toMatchObject({
      recommendedMinutes: advice.recommendedMinutes,
    });
  });

  it("asks a language goal for the hours that reach the level aimed for, and keeps new lessons to the date", async () => {
    const user = await userFixture();

    const library = await planLibraryFixture({
      skills: [{ lessons: 6 }, { lessons: 6 }, { lessons: 6 }],
    });

    const interview = new Date("2020-12-28T00:00:00Z");

    const { goal, plan } = await unplannedGoalFixture({
      dailyMinutes: 50,
      details: { level: "B1+", targetScore: "B2" },
      kind: "language",
      settings: { startDate: "2020-09-28", weekdayMinutes: [0, 45, 45, 45, 45, 45, 0] },
      targetDate: interview,
      targetLanguage: "en",
      userId: user.id,
    });

    mockSession(user.id);

    vi.mocked(getRequestProgressDateContext).mockResolvedValue({
      currentDate: new Date("2020-09-28T00:00:00Z"),
      currentInstant: NOW,
      timeZone: "UTC",
    });

    await createSetUpGoalPlan({ goalId: goal.id, graph: library.graph });

    const stored = await prisma.plan.findUniqueOrThrow({ where: { id: plan.id } });
    const graph = stored.graph as { skills: { lessons: number }[] };

    expect(graph.skills.reduce((total, skill) => total + skill.lessons, 0)).toBe(656);

    const items = await prisma.planItem.findMany({ where: { planId: plan.id } });
    const lastWeek = new Date("2020-12-21T00:00:00Z").getTime();

    expect(items.filter((item) => item.kind === "review")).toStrictEqual([]);

    expect(
      items.find((item) => item.kind === "boss")?.scheduledFor?.getTime(),
    ).toBeGreaterThanOrEqual(lastWeek);

    const advice = await readAdvice(goal.id, WEEKDAYS);

    expect(advice.recommendedMinutes).toBeGreaterThan(60);
  });

  it("reads only the learner's own goal", async () => {
    const { goal, library } = await setup();
    await createSetUpGoalPlan({ goalId: goal.id, graph: library.graph });

    const stranger = await userFixture();
    mockSession(stranger.id);

    await expect(
      getPlanTimeAdvice({ goalId: goal.id, input: { studyDays: EVERY_DAY } }),
    ).resolves.toStrictEqual({ status: "notFound" });
  });
});
