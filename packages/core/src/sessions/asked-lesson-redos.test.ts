import { randomUUID } from "node:crypto";
import { prisma } from "@zoonk/db";
import {
  layOutPlanFixture,
  planChangeFixture,
  planItemFixture,
} from "@zoonk/testing/fixtures/goals";
import { attemptFixture } from "@zoonk/testing/fixtures/learner";
import { learningEventFixture } from "@zoonk/testing/fixtures/learning-events";
import { playableLessonFixture } from "@zoonk/testing/fixtures/playable-lessons";
import { examBlueprintFixture } from "@zoonk/testing/fixtures/sources";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { CGU } from "../exams/mocks/_test-utils/cgu-written";
import { setupPlayableLesson } from "../lesson-player/_test-utils/playable-lesson-setup";
import { completeLibraryLesson } from "../lesson-player/complete-library-lesson";
import { startLibraryLesson } from "../lesson-player/start-library-lesson";
import { addLessonRedos, readLessonRedos } from "../plans/_utils/lesson-redos";
import { decidePlanChange } from "../plans/decide-plan-change";
import { getGoalPlan } from "../plans/get-goal-plan";
import { parsePlanSettings } from "../plans/planner/plan-state";
import { SESSION_NOW, daysAgo, sessionGoalFixture } from "./_test-utils/session-goal";
import { loadSessionBuildInput } from "./_utils/load-build-inputs";
import { followPlanChangeToday } from "./_utils/refresh-day-session";
import { openStudyDay } from "./open-study-day";
import { buildSessionBlocks } from "./session-builder";

const STUDY_DAY = "2026-09-30";
const MISSED_DAY = "2026-09-29";
const TIME_ZONE = "UTC";

async function setup({
  dailyMinutes = 45,
  examBlueprintId,
  redoMinutes = 4,
}: { dailyMinutes?: number; examBlueprintId?: string; redoMinutes?: number } = {}) {
  const { lesson, user } = await setupPlayableLesson({ steps: ["summary"] });

  const { goal, items, plan } = await sessionGoalFixture({
    challengesDone: true,
    goal: {
      createdAt: daysAgo(7),
      dailyMinutes,
      ...(examBlueprintId && { examBlueprintId, kind: "exam", targetDate: new Date("2026-11-01") }),
    },
    userId: user.id,
  });

  const change = await planChangeFixture({
    kind: "edited",
    payload: { operations: [{ kind: "setDailyMinutes", minutes: 45 }], versionAfter: plan.version },
    planId: plan.id,
    status: "applied",
  });

  const redo = { from: MISSED_DAY, id: change.id, lessonId: lesson.id, minutes: redoMinutes };

  const pending = { ...redo, id: randomUUID() };
  const settings = addLessonRedos(parsePlanSettings(plan.settings), [redo, pending]);

  await Promise.all([
    prisma.plan.update({ data: { settings }, where: { id: plan.id } }),
    learningEventFixture({
      contentIds: { lessonId: lesson.id },
      endedAt: daysAgo(5),
      userId: user.id,
    }),
  ]);

  async function read() {
    const saved = await prisma.plan.findUniqueOrThrow({ where: { id: plan.id } });
    return readLessonRedos(parsePlanSettings(saved.settings));
  }

  async function open(shownDate: string) {
    const result = await openStudyDay({ goalId: goal.id, shownDate, timeZone: TIME_ZONE });

    if (result.status !== "opened") {
      throw new Error(`Opening today's redo returned ${result.status}`);
    }

    return result.sessionId;
  }

  return { change, goal, items, lesson, open, pending, plan, read, redo, user };
}

async function setupTwoMissedRedos(dailyMinutes: number) {
  const fixture = await setup({ dailyMinutes });
  const { lesson } = await playableLessonFixture({ steps: ["summary"] });
  const { plan, redo } = fixture;
  const second = { ...redo, id: randomUUID(), lessonId: lesson.id };
  const settings = addLessonRedos(parsePlanSettings(plan.settings), [redo, second]);

  await prisma.plan.update({ data: { settings }, where: { id: plan.id } });

  return { ...fixture, second };
}

function redoBlocks(sessionId: string) {
  return prisma.studySessionBlock.findMany({
    orderBy: { position: "asc" },
    where: { payload: { equals: "asked", path: ["returning"] }, sessionId },
  });
}

async function addWeeklyCheckpoint({
  date,
  items,
  plan,
  user,
}: Pick<Awaited<ReturnType<typeof setup>>, "items" | "plan" | "user"> & { date: string }) {
  return Promise.all([
    planItemFixture({
      kind: "checkpoint",
      minutes: 15,
      planId: plan.id,
      position: 999,
      scheduledFor: new Date(date),
    }),
    ...items.map((item) =>
      attemptFixture({
        answeredAt: daysAgo(1),
        itemId: item.id,
        skillId: item.skillId,
        userId: user.id,
      }),
    ),
  ]);
}

describe("requested lesson redos", () => {
  beforeEach(() => {
    vi.useFakeTimers({ toFake: ["Date"] });
    vi.setSystemTime(SESSION_NOW);
  });

  afterEach(() => vi.useRealTimers());

  it("defers an overdue redo when a weekly checkpoint leaves too little room", async () => {
    const fixture = await setup({ dailyMinutes: 20, redoMinutes: 8 });
    const { goal, open, plan, redo } = fixture;
    const next = "2026-10-01";
    const [checkpoint] = await addWeeklyCheckpoint({ ...fixture, date: STUDY_DAY });
    await layOutPlanFixture(plan.id);

    await expect(getGoalPlan(goal.id)).resolves.toMatchObject({
      plan: {
        pendingRedos: expect.arrayContaining([
          expect.objectContaining({ date: next, id: redo.id }),
        ]),
      },
      status: "ready",
    });

    const sessionId = await open(STUDY_DAY);

    await expect(
      prisma.studySessionBlock.findMany({ where: { sessionId } }),
    ).resolves.toStrictEqual(
      expect.arrayContaining([expect.objectContaining({ kind: "checkpoint" })]),
    );

    await expect(redoBlocks(sessionId)).resolves.toStrictEqual([]);

    await expect(getGoalPlan(goal.id)).resolves.toMatchObject({
      plan: {
        pendingRedos: expect.arrayContaining([
          expect.objectContaining({ date: next, id: redo.id }),
        ]),
      },
      status: "ready",
    });

    await prisma.planItem.update({ data: { status: "done" }, where: { id: checkpoint.id } });
    vi.setSystemTime(daysAgo(-1));

    await expect(redoBlocks(await open(next))).resolves.toMatchObject([
      { payload: { lessonRedoId: redo.id } },
    ]);
  });

  it("serves only the missed redo that fits and shows the next one on tomorrow's plan", async () => {
    const { goal, open, redo, second } = await setupTwoMissedRedos(5);
    const sessionId = await open(STUDY_DAY);

    await expect(redoBlocks(sessionId)).resolves.toMatchObject([
      { estimatedMinutes: 4, payload: { lessonRedoId: redo.id } },
    ]);

    await expect(getGoalPlan(goal.id)).resolves.toMatchObject({
      plan: {
        pendingRedos: [
          { date: STUDY_DAY, id: redo.id },
          { date: "2026-10-01", id: second.id },
        ],
      },
      status: "ready",
    });
  });

  it("keeps a started redo playable when a shorter day defers the unstarted redo", async () => {
    const { goal, lesson, open, redo, second, user } = await setupTwoMissedRedos(10);
    const sessionId = await open(STUDY_DAY);
    const initial = await redoBlocks(sessionId);

    expect(initial).toMatchObject([
      { payload: { lessonRedoId: redo.id } },
      { payload: { lessonRedoId: second.id } },
    ]);

    const [first] = initial;

    if (!first) {
      throw new Error("Expected a redo block to start");
    }

    const started = await startLibraryLesson({
      input: {
        opening: { target: { blockId: first.id, kind: "block" }, timeZone: TIME_ZONE },
        timeZone: TIME_ZONE,
      },
      lessonId: lesson.id,
    });

    if (started.status !== "started") {
      throw new Error(`Expected to start the redo, got ${started.status}`);
    }

    await prisma.goal.update({ data: { dailyMinutes: 5 }, where: { id: goal.id } });

    await followPlanChangeToday({
      goalId: goal.id,
      localDate: new Date(STUDY_DAY),
      timeZone: TIME_ZONE,
      userId: user.id,
    });

    await expect(redoBlocks(sessionId)).resolves.toMatchObject([
      { id: first.id, status: "active" },
    ]);

    await expect(getGoalPlan(goal.id)).resolves.toMatchObject({
      plan: {
        pendingRedos: [
          { date: STUDY_DAY, id: redo.id },
          { date: "2026-10-01", id: second.id },
        ],
      },
      status: "ready",
    });

    await expect(
      completeLibraryLesson({
        input: { runId: started.run.runId, timeZone: TIME_ZONE },
        lessonId: lesson.id,
      }),
    ).resolves.toMatchObject({ status: "completed" });

    vi.setSystemTime(daysAgo(-1));
    const next = await open("2026-10-01");

    await expect(redoBlocks(next)).resolves.toMatchObject([
      { payload: { lessonRedoId: second.id } },
    ]);
  });

  it("serves the plan lesson alone when its earlier redo is still due", async () => {
    const { lesson, open, plan, read, redo } = await setup();

    const item = await planItemFixture({
      lessonId: lesson.id,
      planId: plan.id,
      position: 999,
      scheduledFor: new Date(STUDY_DAY),
      status: "todo",
    });

    const sessionId = await open(STUDY_DAY);

    const blocks = await prisma.studySessionBlock.findMany({
      where: { lessonId: lesson.id, sessionId },
    });

    expect(blocks).toMatchObject([{ payload: { planItemId: item.id } }]);

    await expect(read()).resolves.toStrictEqual(
      expect.arrayContaining([expect.objectContaining({ ...redo, status: "pending" })]),
    );
  });

  it("carries a missed redo to an open day and atomically settles only the bound replay", async () => {
    const { goal, lesson, open, pending, plan, read, redo, user } = await setup();

    await expect(getGoalPlan(goal.id)).resolves.toMatchObject({
      plan: {
        pendingRedos: [
          { date: STUDY_DAY, id: redo.id, lessonTitle: lesson.title },
          { date: "2026-10-01", id: pending.id, lessonTitle: lesson.title },
        ],
      },
      status: "ready",
    });

    const sessionId = await open(STUDY_DAY);

    const block = await prisma.studySessionBlock.findFirstOrThrow({
      where: {
        lessonId: lesson.id,
        payload: { equals: redo.id, path: ["lessonRedoId"] },
        sessionId,
      },
    });

    expect(block.payload).toMatchObject({ returning: "asked" });

    const opening = { target: { blockId: block.id, kind: "block" as const }, timeZone: TIME_ZONE };

    const bound = await startLibraryLesson({
      input: { opening, timeZone: TIME_ZONE },
      lessonId: lesson.id,
    });

    const standalone = await startLibraryLesson({
      input: { timeZone: TIME_ZONE },
      lessonId: lesson.id,
    });

    if (bound.status !== "started" || standalone.status !== "started") {
      throw new Error("The requested and standalone plays must both start");
    }

    const complete = (runId: string) =>
      completeLibraryLesson({ input: { runId, timeZone: TIME_ZONE }, lessonId: lesson.id });

    expect(standalone.run.runId).not.toBe(bound.run.runId);
    await expect(complete(standalone.run.runId)).resolves.toMatchObject({ status: "completed" });

    await expect(read()).resolves.toMatchObject([
      { ...redo, status: "pending" },
      { ...pending, status: "pending" },
    ]);

    const planItem = await planItemFixture({
      lessonId: lesson.id,
      planId: plan.id,
      position: 999,
      status: "todo",
    });

    const results = await Promise.all([complete(bound.run.runId), complete(bound.run.runId)]);

    expect(results.map((result) => result.status)).toStrictEqual(["completed", "completed"]);
    await expect(complete(bound.run.runId)).resolves.toMatchObject({ status: "completed" });

    await expect(read()).resolves.toMatchObject([
      { ...redo, completedOn: STUDY_DAY, status: "done" },
      { ...pending, status: "pending" },
    ]);

    await expect(
      prisma.learningEvent.findUniqueOrThrow({ where: { id: bound.run.runId } }),
    ).resolves.toMatchObject({ contentIds: { studySessionBlockId: block.id }, kind: "review" });

    await expect(
      prisma.learningEvent.count({ where: { kind: "lesson", userId: user.id } }),
    ).resolves.toBe(1);

    await expect(
      prisma.planItem.findUniqueOrThrow({ where: { id: planItem.id } }),
    ).resolves.toMatchObject({ status: "todo" });

    await prisma.planItem.update({
      data: { completedAt: SESSION_NOW, status: "done" },
      where: { id: planItem.id },
    });

    vi.setSystemTime(daysAgo(-1));
    const next = await open("2026-10-01");

    await expect(
      prisma.studySessionBlock.findMany({
        select: { payload: true },
        where: {
          lessonId: lesson.id,
          payload: { equals: "asked", path: ["returning"] },
          sessionId: next,
        },
      }),
    ).resolves.toMatchObject([{ payload: { lessonRedoId: pending.id } }]);
  });

  it("keeps the redo date in Plan and Today aligned across a written test", async () => {
    const { goal, plan, redo, user } = await setup();
    const row = await prisma.plan.findUniqueOrThrow({ where: { id: plan.id } });
    const settings = parsePlanSettings(row.settings);
    const next = "2026-10-01";

    await prisma.plan.update({
      data: {
        settings: {
          ...settings,
          writingSchedule: [
            { date: STUDY_DAY, minutes: 20, tasks: [], test: { day: null, title: "Written test" } },
          ],
        },
      },
      where: { id: plan.id },
    });

    await expect(getGoalPlan(goal.id)).resolves.toMatchObject({
      plan: {
        pendingRedos: expect.arrayContaining([
          { date: next, id: redo.id, lessonId: redo.lessonId, lessonTitle: expect.any(String) },
        ]),
      },
      status: "ready",
    });

    async function todayRedos(date: string) {
      const input = await loadSessionBuildInput({
        goal,
        localDate: new Date(date),
        now: new Date(),
        timeZone: TIME_ZONE,
        userId: user.id,
      });

      return buildSessionBlocks(input).blocks.filter(
        ({ payload }) => payload.returning === "asked",
      );
    }

    await expect(todayRedos(STUDY_DAY)).resolves.toStrictEqual([]);

    vi.setSystemTime(daysAgo(-1));

    await expect(todayRedos(next)).resolves.toMatchObject([{ payload: { lessonRedoId: redo.id } }]);
  });

  it("keeps only writing on a full day and moves the redo to the next day", async () => {
    const blueprint = await examBlueprintFixture({ structure: CGU });

    const { goal, plan, open, redo } = await setup({
      dailyMinutes: 20,
      examBlueprintId: blueprint.id,
    });

    await layOutPlanFixture(plan.id);

    const row = await prisma.plan.findUniqueOrThrow({ where: { id: plan.id } });
    const next = "2026-10-01";

    await prisma.plan.update({
      data: {
        settings: {
          ...parsePlanSettings(row.settings),
          writingSchedule: [
            {
              date: STUDY_DAY,
              minutes: 20,
              tasks: [{ minutes: 20, taskKey: "short", title: "Short question", unit: "answer" }],
            },
          ],
        },
      },
      where: { id: plan.id },
    });

    await expect(getGoalPlan(goal.id)).resolves.toMatchObject({
      plan: {
        pendingRedos: expect.arrayContaining([
          expect.objectContaining({ date: next, id: redo.id }),
        ]),
      },
      status: "ready",
    });

    const sessionId = await open(STUDY_DAY);

    await expect(
      prisma.studySessionBlock.findMany({
        select: { estimatedMinutes: true, kind: true },
        where: { sessionId },
      }),
    ).resolves.toStrictEqual([{ estimatedMinutes: 20, kind: "produce" }]);

    vi.setSystemTime(daysAgo(-1));

    await expect(redoBlocks(await open(next))).resolves.toMatchObject([
      { payload: { lessonRedoId: redo.id } },
    ]);
  });

  it("serves the redo on the date Plan shows across writing, checkpoint, and mock days", async () => {
    const blueprint = await examBlueprintFixture({ structure: CGU });

    const fixture = await setup({
      dailyMinutes: 20,
      examBlueprintId: blueprint.id,
      redoMinutes: 8,
    });

    const { goal, open, plan, redo, user } = fixture;
    const checkpointDay = "2026-10-01";
    const mockDay = "2026-10-02";
    const redoDay = "2026-10-03";
    const [checkpoint] = await addWeeklyCheckpoint({ ...fixture, date: checkpointDay });

    const [mock, row] = await Promise.all([
      planItemFixture({
        kind: "mock",
        minutes: 20,
        planId: plan.id,
        position: 1000,
        scheduledFor: new Date(mockDay),
      }),
      prisma.plan.findUniqueOrThrow({ where: { id: plan.id } }),
      prisma.subscription.create({
        data: { plan: "plus", provider: "zoonk", referenceId: user.id, status: "active" },
      }),
    ]);

    await layOutPlanFixture(plan.id);
    const settings = parsePlanSettings(row.settings);

    await prisma.plan.update({
      data: {
        settings: {
          ...settings,
          writingSchedule: [
            {
              date: STUDY_DAY,
              minutes: 20,
              tasks: [{ minutes: 20, taskKey: "short", title: "Short question", unit: "answer" }],
            },
          ],
        },
      },
      where: { id: plan.id },
    });

    async function expectTodayWithoutRedo(date: string, kind: "produce" | "checkpoint") {
      vi.setSystemTime(new Date(`${date}T12:00:00Z`));

      await expect(getGoalPlan(goal.id)).resolves.toMatchObject({
        plan: {
          pendingRedos: expect.arrayContaining([
            expect.objectContaining({ date: redoDay, id: redo.id }),
          ]),
        },
        status: "ready",
      });

      const sessionId = await open(date);

      await expect(redoBlocks(sessionId)).resolves.toStrictEqual([]);

      await expect(
        prisma.studySessionBlock.findMany({ where: { kind, sessionId } }),
      ).resolves.toHaveLength(1);
    }

    await expectTodayWithoutRedo(STUDY_DAY, "produce");
    await expectTodayWithoutRedo(checkpointDay, "checkpoint");
    await prisma.planItem.update({ data: { status: "done" }, where: { id: checkpoint.id } });
    await expectTodayWithoutRedo(mockDay, "checkpoint");
    await prisma.planItem.update({ data: { status: "done" }, where: { id: mock.id } });

    vi.setSystemTime(new Date(`${redoDay}T12:00:00Z`));

    await expect(getGoalPlan(goal.id)).resolves.toMatchObject({
      plan: {
        pendingRedos: expect.arrayContaining([
          expect.objectContaining({ date: redoDay, id: redo.id }),
        ]),
      },
      status: "ready",
    });

    await expect(redoBlocks(await open(redoDay))).resolves.toMatchObject([
      { payload: { lessonRedoId: redo.id } },
    ]);
  });

  it("keeps its completed redo when restoring the plan", async () => {
    const { change, goal, plan, read, redo } = await setup();
    const current = await prisma.plan.findUniqueOrThrow({ where: { id: plan.id } });
    const settings = parsePlanSettings(current.settings);

    await prisma.plan.update({
      data: {
        settings: {
          ...settings,
          lessonRedos: [{ ...redo, completedOn: STUDY_DAY, status: "done" }],
        },
      },
      where: { id: plan.id },
    });

    await expect(
      decidePlanChange({ changeId: change.id, goalId: goal.id, input: { status: "undone" } }),
    ).resolves.toMatchObject({ change: { status: "undone" }, status: "updated" });

    await expect(read()).resolves.toStrictEqual([
      { ...redo, completedOn: STUDY_DAY, status: "done" },
    ]);
  });
});
