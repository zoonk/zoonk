import { prisma } from "@zoonk/db";
import { learningProfileFixture } from "@zoonk/testing/fixtures/learning-profiles";
import { userFixture } from "@zoonk/testing/fixtures/users";
import { isJsonObject } from "@zoonk/utils/json";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { runDeferredWork } from "../_test-utils/deferred-work";
import { mockSession } from "../_test-utils/mock-session";
import { planLibraryFixture, unplannedGoalFixture } from "../plans/_test-utils/plan-library";
import { createSetUpGoalPlan } from "../plans/_test-utils/set-up-plan";
import { parsePlanChangePayload } from "../plans/_utils/plan-change-payload";
import { loadTodayPlanChange } from "../plans/_utils/today-plan-change";
import { changeGoalPlan } from "../plans/change-goal-plan";
import { getGoalPlan } from "../plans/get-goal-plan";
import { findPlanTimeToCover } from "../plans/get-time-advice";
import { refreshGoalPlan } from "../plans/refresh-goal-plan";
import { getRequestProgressDateContext } from "../progress/get-request-date-context";
import { getTodayStudySession } from "./_test-utils/open-today";
import { settleSessionDay } from "./_utils/settle-session-day";
import { readBlockPayload } from "./block-payload";
import { catchUpToday } from "./catch-up-today";
import { getSessionDayMinutes } from "./fresh-start";
import { setStudyBlockSkipped } from "./set-study-block-skipped";

function setToday(isoDate: string) {
  const instant = new Date(`${isoDate}T12:00:00Z`);
  vi.setSystemTime(instant);

  vi.mocked(getRequestProgressDateContext).mockResolvedValue({
    currentDate: new Date(`${isoDate}T00:00:00Z`),
    currentInstant: instant,
    timeZone: "UTC",
  });
}

async function examGoal(userId: string, { chapterPerSkill = false } = {}) {
  const library = await planLibraryFixture({
    chapterPerSkill,
    skills: [
      { area: "Math", lessons: 20, weight: 5 },
      { area: "Law", lessons: 20, weight: 3 },
      { area: "Portuguese", lessons: 20, weight: 1 },
    ],
  });

  const { goal, plan } = await unplannedGoalFixture({
    dailyMinutes: 30,
    kind: "exam",
    settings: { startDate: "2020-09-28" },
    targetDate: new Date("2020-11-29T00:00:00Z"),
    timezone: "UTC",
    userId,
  });

  await createSetUpGoalPlan({ goalId: goal.id, graph: library.graph });

  return { goal, plan };
}

async function learnGoal(userId: string) {
  const library = await planLibraryFixture({ skills: [{ lessons: 12 }, { lessons: 12 }] });

  const { goal, plan } = await unplannedGoalFixture({
    dailyMinutes: 15,
    settings: { startDate: "2020-09-28" },
    timezone: "UTC",
    userId,
  });

  await createSetUpGoalPlan({ goalId: goal.id, graph: library.graph });

  return { goal, plan };
}

const SEARCHED_KEYS = ["dailyMinutes", "fittingDate", "fullDepth", "maximumShare"];

function expectOnlyFacts(payload: unknown) {
  const saved = isJsonObject(payload) && isJsonObject(payload.behind) ? payload.behind : null;

  expect(saved).not.toBeNull();

  for (const key of SEARCHED_KEYS) {
    expect(saved).not.toHaveProperty(key);
  }
}

async function findTime(goalId: string) {
  const result = await findPlanTimeToCover({ goalId, input: {} });
  return result.status === "ready" && result.time.ready ? result.time : null;
}

async function learner() {
  const user = await userFixture();
  mockSession(user.id);
  return user;
}

async function openToday(goalId: string) {
  const finishDeferredWork = runDeferredWork();
  const result = await getTodayStudySession({ goalId, timeZone: "UTC" });
  await finishDeferredWork();

  if (result.status !== "ready") {
    throw new Error(`Expected today's session, got ${result.status}`);
  }

  return prisma.studySession.findUniqueOrThrow({
    include: { blocks: { orderBy: { position: "asc" } } },
    where: { id: result.session.id },
  });
}

type Day = Awaited<ReturnType<typeof openToday>>;

function lessonIds(day: Day): string[] {
  return day.blocks.flatMap((block) =>
    block.kind === "learn" && block.lessonId ? [block.lessonId] : [],
  );
}

async function finishLessons({ count, day, planId }: { count: number; day: Day; planId: string }) {
  const finished = day.blocks.filter((block) => block.kind === "learn").slice(0, count);

  await prisma.studySessionBlock.updateMany({
    data: { completedAt: new Date(), startedAt: new Date(), status: "completed" },
    where: { id: { in: finished.map((block) => block.id) } },
  });

  await prisma.studySession.update({ data: { startedAt: new Date() }, where: { id: day.id } });

  await prisma.planItem.updateMany({
    data: { completedAt: new Date(), status: "done" },
    where: { lessonId: { in: finished.flatMap((block) => block.lessonId ?? []) }, planId },
  });

  return day.blocks
    .filter((block) => block.kind === "learn" && !finished.includes(block))
    .flatMap((block) => block.lessonId ?? []);
}

async function todoLessons(planId: string) {
  const items = await prisma.planItem.findMany({
    where: { kind: "lesson", lessonId: { not: null }, planId, status: "todo" },
  });

  return items.flatMap((item) => item.lessonId ?? []).toSorted((a, b) => a.localeCompare(b));
}

async function openTodayView(goalId: string) {
  const day = await openToday(goalId);
  const view = await getTodayStudySession({ goalId, timeZone: "UTC" });

  if (view.status !== "ready") {
    throw new Error(`Expected today's session, got ${view.status}`);
  }

  return { day, view: view.session };
}

async function datedGoal(userId: string) {
  const library = await planLibraryFixture({ skills: [{ lessons: 4 }, { lessons: 4 }] });

  const { goal, plan } = await unplannedGoalFixture({
    dailyMinutes: 12,
    settings: { startDate: "2020-09-28" },
    targetDate: new Date("2020-10-09T00:00:00Z"),
    timezone: "UTC",
    userId,
  });

  await createSetUpGoalPlan({ goalId: goal.id, graph: library.graph });

  return { goal, plan };
}

async function readStatus(goalId: string) {
  const result = await getGoalPlan(goalId);
  return result.status === "ready" ? result.plan.status : null;
}

describe("work an earlier day left", () => {
  beforeEach(() => {
    vi.useFakeTimers({ toFake: ["Date"] });
    setToday("2020-09-28");
  });

  afterEach(() => {
    vi.useRealTimers();
  });

  it("opens the next day with a partly missed day's lessons, in order, at the day's size", async () => {
    const user = await learner();
    const { goal, plan } = await examGoal(user.id);
    await learningProfileFixture({ activeGoalId: goal.id, userId: user.id });

    const monday = await openToday(goal.id);
    const left = await finishLessons({ count: 2, day: monday, planId: plan.id });
    const todo = await todoLessons(plan.id);

    setToday("2020-09-29");
    const tuesday = await openToday(goal.id);

    expect(left.length).toBeGreaterThan(0);
    expect(lessonIds(tuesday).slice(0, left.length)).toStrictEqual(left);
    expect(tuesday.plannedMinutes).toBeLessThanOrEqual(goal.dailyMinutes + 5);
    await expect(todoLessons(plan.id)).resolves.toStrictEqual(todo);

    const changes = await prisma.planChange.findMany({ where: { planId: plan.id } });

    expect(changes).toMatchObject([{ kind: "missedDays", payload: { days: 1 } }]);
  });

  it("opens the next day with every lesson of a day the learner opened and didn't study", async () => {
    const user = await learner();
    const { goal, plan } = await examGoal(user.id);

    const monday = await openToday(goal.id);
    const left = lessonIds(monday);

    setToday("2020-09-29");
    const tuesday = await openToday(goal.id);

    expect(lessonIds(tuesday).slice(0, left.length)).toStrictEqual(left);
    expect(tuesday.plannedMinutes).toBeLessThanOrEqual(goal.dailyMinutes + 5);

    const todo = await todoLessons(plan.id);

    expect(todo.length).toBeGreaterThan(0);
  });

  it("brings a learner-skipped lesson back on the next study day", async () => {
    const user = await learner();
    const { goal, plan } = await examGoal(user.id);

    const monday = await openToday(goal.id);
    const skipped = monday.blocks.find((block) => block.kind === "learn");

    expect(skipped).toBeDefined();

    await expect(
      setStudyBlockSkipped({
        skipRevision: null,
        skipped: true,
        target: { blockId: skipped!.id, kind: "block" },
        timeZone: "UTC",
      }),
    ).resolves.toStrictEqual({ sessionId: monday.id, status: "applied" });

    await expect(todoLessons(plan.id)).resolves.toContain(skipped!.lessonId);

    setToday("2020-09-29");
    const tuesday = await openToday(goal.id);

    expect(lessonIds(tuesday)[0]).toBe(skipped!.lessonId);
  });

  it("carries two missed days, the first day's lessons first", async () => {
    const user = await learner();
    const { goal, plan } = await examGoal(user.id);
    const todo = await todoLessons(plan.id);

    const dueOn = async (isoDate: string) =>
      prisma.planItem
        .findMany({
          orderBy: { position: "asc" },
          where: {
            kind: "lesson",
            planId: plan.id,
            scheduledFor: new Date(`${isoDate}T00:00:00Z`),
          },
        })
        .then((items) => items.flatMap((item) => item.lessonId ?? []));

    const missed = [...(await dueOn("2020-09-28")), ...(await dueOn("2020-09-29"))];

    setToday("2020-09-30");
    const wednesday = await openToday(goal.id);

    const due = await dueOn("2020-09-30");

    expect(due).toStrictEqual(missed.slice(0, due.length));
    expect(lessonIds(wednesday).slice(0, due.length)).toStrictEqual(due);
    expect(wednesday.plannedMinutes).toBeLessThanOrEqual(goal.dailyMinutes + 5);
    await expect(todoLessons(plan.id)).resolves.toStrictEqual(todo);

    const rest = missed.slice(due.length);
    const thursday = await dueOn("2020-10-01");

    expect(thursday.slice(0, rest.length)).toStrictEqual(rest);
  });

  it("puts a missed day's lessons first even when today's lessons come earlier in the plan", async () => {
    const user = await learner();
    const { goal, plan } = await examGoal(user.id, { chapterPerSkill: true });

    const monday = await openToday(goal.id);

    const mondayItems = await prisma.planItem.findMany({
      where: { lessonId: { in: lessonIds(monday) }, planId: plan.id },
    });

    const byLesson = new Map(mondayItems.map((item) => [item.lessonId, item]));
    const firstSkillId = byLesson.get(lessonIds(monday)[0] ?? "")?.skillId;
    const movedItems = mondayItems.filter((item) => item.skillId === firstSkillId);

    await prisma.planItem.updateMany({
      data: { scheduledFor: new Date("2020-09-29T00:00:00Z") },
      where: { id: { in: movedItems.map((item) => item.id) } },
    });

    const moved = lessonIds(monday).filter((id) => byLesson.get(id)?.skillId === firstSkillId);
    const behind = lessonIds(monday).filter((id) => byLesson.get(id)?.skillId !== firstSkillId);

    setToday("2020-09-29");
    const tuesday = await openToday(goal.id);

    expect(moved.length).toBeGreaterThan(0);
    expect(behind.length).toBeGreaterThan(0);
    expect(lessonIds(tuesday).slice(0, behind.length)).toStrictEqual(behind);
    expect(lessonIds(tuesday)).toStrictEqual(expect.arrayContaining(moved));

    const saved = await prisma.planItem.findMany({
      orderBy: { position: "asc" },
      where: { lessonId: { in: lessonIds(tuesday) }, planId: plan.id },
    });

    expect(saved.flatMap((item) => item.lessonId ?? [])).toStrictEqual(lessonIds(tuesday));
  });

  it("keeps a missed day's lessons when the learner changes their time the next day", async () => {
    const user = await learner();
    const { goal, plan } = await examGoal(user.id);

    const monday = await openToday(goal.id);
    const left = await finishLessons({ count: 1, day: monday, planId: plan.id });
    const todo = await todoLessons(plan.id);

    setToday("2020-09-29");
    await openToday(goal.id);

    await changeGoalPlan({
      goalId: goal.id,
      input: { operations: [{ kind: "setDailyMinutes", minutes: 45 }], timeZone: "UTC" },
    });

    const tuesday = await openToday(goal.id);

    expect(lessonIds(tuesday).slice(0, left.length)).toStrictEqual(left);
    await expect(todoLessons(plan.id)).resolves.toStrictEqual(todo);
  });

  it("settles each of a learner's goals on its own", async () => {
    const user = await learner();
    const [exam, learn] = [await examGoal(user.id), await learnGoal(user.id)];

    const examMonday = await openToday(exam.goal.id);
    const learnMonday = await openToday(learn.goal.id);
    const examLeft = await finishLessons({ count: 1, day: examMonday, planId: exam.plan.id });
    const learnTodo = await todoLessons(learn.plan.id);

    await finishLessons({
      count: lessonIds(learnMonday).length,
      day: learnMonday,
      planId: learn.plan.id,
    });

    const learnPlan = await prisma.plan.findUniqueOrThrow({ where: { id: learn.plan.id } });

    setToday("2020-09-29");
    const [examTuesday] = [await openToday(exam.goal.id), await openToday(learn.goal.id)];

    expect(lessonIds(examTuesday).slice(0, examLeft.length)).toStrictEqual(examLeft);

    const learnAfter = await prisma.plan.findUniqueOrThrow({ where: { id: learn.plan.id } });

    expect(learnAfter.version).toBe(learnPlan.version);

    const learnLeft = await todoLessons(learn.plan.id);

    expect(learnLeft.length).toBeLessThan(learnTodo.length);
  });
});

describe("falling behind", () => {
  beforeEach(() => {
    vi.useFakeTimers({ toFake: ["Date"] });
    setToday("2020-09-28");
  });

  afterEach(() => {
    vi.useRealTimers();
  });

  it("asks what to do when days away put the date at risk", async () => {
    const user = await learner();
    const { goal, plan } = await datedGoal(user.id);
    await learningProfileFixture({ activeGoalId: goal.id, userId: user.id });

    await expect(prisma.plan.findUniqueOrThrow({ where: { id: plan.id } })).resolves.toMatchObject({
      coveredShare: 1,
    });

    setToday("2020-10-07");
    const result = await getTodayStudySession({ goalId: goal.id, timeZone: "UTC" });

    expect(result.status).toBe("ready");

    const [change] = await prisma.planChange.findMany({ where: { planId: plan.id } });
    const { behind } = parsePlanChangePayload(change?.payload);

    expect(change?.kind).toBe("missedDays");

    expect(behind).toMatchObject({
      coveredBefore: 1,
      currentMinutes: goal.dailyMinutes,
      measure: "goal",
    });

    expect(behind?.coveredAfter ?? 1).toBeLessThan(1);

    expectOnlyFacts(change?.payload);

    const found = await findTime(goal.id);

    expect(found?.recommendedMinutes ?? 0).toBeGreaterThan(goal.dailyMinutes);
  });

  it("asks what to do when the one day left can't hold what days away left", async () => {
    const user = await learner();
    const { goal, plan } = await datedGoal(user.id);
    await learningProfileFixture({ activeGoalId: goal.id, userId: user.id });

    setToday("2020-10-08");
    const result = await getTodayStudySession({ goalId: goal.id, timeZone: "UTC" });

    expect(result.status).toBe("ready");

    const [change] = await prisma.planChange.findMany({ where: { planId: plan.id } });
    const { behind } = parsePlanChangePayload(change?.payload);

    expect(change?.kind).toBe("missedDays");
    expect.soft(behind).toMatchObject({ coveredBefore: 1, measure: "goal" });
    expect.soft(behind?.coveredAfter ?? 1).toBeLessThan(1);

    const saved = await prisma.plan.findUniqueOrThrow({ where: { id: plan.id } });

    expect.soft(saved.coveredShare ?? 1).toBeLessThan(1);
  });

  it("leaves the time and the date that cover it all to the learner's Find, and Today says only what the missed days did", async () => {
    const user = await learner();

    const library = await planLibraryFixture({
      skills: Array.from({ length: 12 }, () => ({ lessons: 12 })),
    });

    const { goal, plan } = await unplannedGoalFixture({
      dailyMinutes: 12,
      settings: { startDate: "2020-09-28" },
      targetDate: new Date("2020-10-09T00:00:00Z"),
      timezone: "UTC",
      userId: user.id,
    });

    await createSetUpGoalPlan({ goalId: goal.id, graph: library.graph });
    await learningProfileFixture({ activeGoalId: goal.id, userId: user.id });

    setToday("2020-10-07");
    await getTodayStudySession({ goalId: goal.id, timeZone: "UTC" });

    const change = await prisma.planChange.findFirstOrThrow({
      where: { kind: "missedDays", planId: plan.id },
    });

    const { behind } = parsePlanChangePayload(change.payload);

    expect(behind).toMatchObject({ measure: "goal" });
    expect(behind?.coveredAfter ?? 1).toBeLessThan(behind?.coveredBefore ?? 0);

    expectOnlyFacts(change.payload);

    const found = await findTime(goal.id);

    expect(found?.recommendedMinutes).toBeGreaterThan(240);
    expect(found?.fittingDate).toMatch(/^\d{4}-\d{2}-\d{2}$/u);
    expect((found?.fittingDate ?? "") > "2020-10-09").toBe(true);

    const payload = isJsonObject(change.payload) ? change.payload : {};

    await prisma.planChange.update({
      data: {
        payload: {
          ...payload,
          behind: {
            ...behind,
            dailyMinutes: 240,
            fittingDate: null,
            fullDepth: false,
            maximumShare: 0.03,
          },
        },
      },
      where: { id: change.id },
    });

    const today = await prisma.goal
      .findUniqueOrThrow({ where: { id: goal.id } })
      .then((saved) => loadTodayPlanChange({ goal: saved, now: new Date(), timeZone: "UTC" }));

    expect(today?.behind).toStrictEqual(behind);
  });

  it("only moves the plan on when the time left still covers the goal", async () => {
    const user = await learner();
    const { goal, plan } = await datedGoal(user.id);

    setToday("2020-09-29");
    await openToday(goal.id);

    const [change] = await prisma.planChange.findMany({ where: { planId: plan.id } });

    expect(change).toMatchObject({ kind: "missedDays", payload: { behind: null } });
  });
});

describe("catching up", () => {
  beforeEach(() => {
    vi.useFakeTimers({ toFake: ["Date"] });
    setToday("2020-09-28");
  });

  afterEach(() => {
    vi.useRealTimers();
  });

  it("says how far behind, catches up today on a tap, and is on pace once it's done", async () => {
    const user = await learner();
    const { goal, plan } = await examGoal(user.id);

    await openToday(goal.id);
    setToday("2020-09-30");

    const wednesday = await openToday(goal.id);
    const view = await getTodayStudySession({ goalId: goal.id, timeZone: "UTC" });
    const catchUp = view.status === "ready" ? view.session.catchUp : null;

    const settled = await prisma.planChange.findFirstOrThrow({
      where: { kind: "missedDays", planId: plan.id },
    });

    const left = parsePlanChangePayload(settled.payload);

    await expect(readStatus(goal.id)).resolves.toMatchObject({
      kind: "behind",
      lessons: left.carriedItemIds.length,
    });

    await expect(refreshGoalPlan({ goalId: goal.id })).resolves.toStrictEqual({
      status: "unchanged",
    });

    await expect(
      prisma.planChange.count({ where: { kind: "missedDays", planId: plan.id } }),
    ).resolves.toBe(1);

    expect(catchUp?.blockIds).toStrictEqual(
      wednesday.blocks.filter((block) => block.kind === "learn").map((block) => block.id),
    );

    expect(catchUp?.later.lessons).toBeGreaterThan(0);

    expect(catchUp?.later.offered).toBe(true);
    expect(catchUp?.later.minutes).toBeLessThanOrEqual(goal.dailyMinutes * 1.25);

    await prisma.studySessionBlock.updateMany({
      data: { completedAt: new Date(), status: "completed" },
      where: { sessionId: wednesday.id },
    });

    await prisma.studySession.update({ data: { plannedMinutes: 0 }, where: { id: wednesday.id } });
    await settleSessionDay({ sessionId: wednesday.id, timeZone: "UTC", userId: user.id });
    const caughtUp = await catchUpToday({ input: { timeZone: "UTC" }, sessionId: wednesday.id });

    expect(caughtUp.status).toBe("ready");

    if (caughtUp.status !== "ready") {
      throw new Error("Expected catch-up");
    }

    expect(caughtUp.session.sessionBar).toMatchObject({
      completed: wednesday.blocks.length,
      total: wednesday.blocks.length,
    });

    const appended = await prisma.studySessionBlock.findMany({
      where: { sessionId: wednesday.id, status: "pending" },
    });

    expect(appended.length).toBeGreaterThan(0);

    expect(
      appended
        .map((block) => readBlockPayload(block))
        .every((payload) => payload.extra && !payload.reinforcement),
    ).toBe(true);

    expect(caughtUp.status === "ready" && caughtUp.session.catchUp?.later.lessons).toBe(0);

    await expect(
      catchUpToday({ input: { timeZone: "UTC" }, sessionId: wednesday.id }),
    ).resolves.toStrictEqual({ status: "nothingToCatchUp" });

    await prisma.planItem.updateMany({
      data: { status: "done" },
      where: { id: { in: left.carriedItemIds } },
    });

    await expect(readStatus(goal.id)).resolves.not.toMatchObject({ kind: "behind" });
  });

  it("counts only the lessons a day can hold, not a stand-in still waiting for its lessons", async () => {
    const user = await learner();
    const library = await planLibraryFixture({ skills: [{ lessons: 2 }, { lessons: 0, size: 2 }] });

    const { goal, plan } = await unplannedGoalFixture({
      dailyMinutes: 15,
      settings: { startDate: "2020-09-28" },
      timezone: "UTC",
      userId: user.id,
    });

    await createSetUpGoalPlan({ goalId: goal.id, graph: library.graph });

    await openToday(goal.id);
    setToday("2020-09-30");

    const day = await openToday(goal.id);
    const view = await getTodayStudySession({ goalId: goal.id, timeZone: "UTC" });
    const catchUp = view.status === "ready" ? view.session.catchUp : null;

    const settled = await prisma.planChange.findFirstOrThrow({
      where: { kind: "missedDays", planId: plan.id },
    });

    const carried = await prisma.planItem.findMany({
      where: { id: { in: parsePlanChangePayload(settled.payload).carriedItemIds } },
    });

    const lessons = carried.filter((item) => item.lessonId !== null);

    expect(carried.some((item) => item.lessonId === null && item.chapterId === null)).toBe(true);
    expect(lessons.length).toBeGreaterThan(0);
    expect(catchUp?.lessonsLeft).toBe(lessons.length);
    expect(catchUp?.blockIds).toHaveLength(lessons.length);
    expect(day.blocks.filter((block) => block.kind === "learn")).toHaveLength(lessons.length);

    await expect(readStatus(goal.id)).resolves.toMatchObject({
      kind: "behind",
      lessons: lessons.length,
    });
  });
});

describe("coming back", () => {
  beforeEach(() => {
    vi.useFakeTimers({ toFake: ["Date"] });
    setToday("2020-09-28");
  });

  afterEach(() => {
    vi.useRealTimers();
  });

  it("welcomes back a learner who set the goal up and never studied, lighter and with no backlog", async () => {
    const user = await learner();
    const { goal } = await examGoal(user.id);

    await openToday(goal.id);

    setToday("2020-10-02");
    const { day, view } = await openTodayView(goal.id);

    expect(day.freshStart).toBe("welcomeBack");

    expect(day.plannedMinutes).toBeLessThanOrEqual(
      getSessionDayMinutes({ dailyMinutes: goal.dailyMinutes, freshStart: "welcomeBack" }),
    );

    expect(day.blocks.some((block) => block.kind === "learn")).toBe(true);

    expect(view.freshStart).toBe("welcomeBack");
    expect(view.catchUp).toBeNull();

    await expect(readStatus(goal.id)).resolves.toMatchObject({ kind: "behind" });
  });

  it("offers catching up only when it fits in about one more day, and lets the next days take the rest", async () => {
    const user = await learner();

    const library = await planLibraryFixture({
      skills: [
        { area: "Math", lessons: 20, weight: 5 },
        { area: "Law", lessons: 20, weight: 3 },
      ],
    });

    const { goal } = await unplannedGoalFixture({
      dailyMinutes: 30,
      kind: "exam",
      settings: { startDate: "2020-09-28", weekdayMinutes: [30, 60, 60, 15, 30, 30, 30] },
      targetDate: new Date("2020-11-29T00:00:00Z"),
      timezone: "UTC",
      userId: user.id,
    });

    await createSetUpGoalPlan({ goalId: goal.id, graph: library.graph });

    await openToday(goal.id);
    setToday("2020-09-30");
    const { day, view } = await openTodayView(goal.id);

    expect(day.freshStart).toBeNull();
    expect(view.catchUp?.later.lessons).toBeGreaterThan(0);
    expect(view.catchUp?.later.minutes).toBeGreaterThan(goal.dailyMinutes * 1.25);
    expect(view.catchUp?.later.offered).toBe(false);

    await expect(
      catchUpToday({ input: { timeZone: "UTC" }, sessionId: day.id }),
    ).resolves.toStrictEqual({ status: "nothingToCatchUp" });

    const after = await prisma.studySessionBlock.count({ where: { sessionId: day.id } });

    expect(after).toBe(day.blocks.length);
  });
});
