import { randomUUID } from "node:crypto";
import { prisma } from "@zoonk/db";
import { planItemFixture } from "@zoonk/testing/fixtures/goals";
import { learningProfileFixture } from "@zoonk/testing/fixtures/learning-profiles";
import { lessonSkillFixture, libraryLessonFixture } from "@zoonk/testing/fixtures/library-lessons";
import { userFixture } from "@zoonk/testing/fixtures/users";
import { countDatabaseStatements } from "@zoonk/testing/statement-counter";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { mockAccountSession, mockSession } from "../_test-utils/mock-session";
import { markPlansChanged } from "../learner/_utils/mark-learner-changed";
import { seedPersonaCopy } from "../seed/seed";
import { toDayBlockRef } from "../sessions/day-block";
import { openStudyDay } from "../sessions/open-study-day";
import { answerOnboardingQuestion } from "../view-models/onboarding/answer-onboarding-question";
import { getTodayView } from "../view-models/today/get-today-view";
import { finishChallengesFixture } from "./_test-utils/finish-challenges";
import { planLibraryFixture, unplannedGoalFixture } from "./_test-utils/plan-library";
import { planSummarySchema } from "./_utils/plan-summary";
import { createGoalPlan } from "./create-goal-plan";
import { getGoalPlan } from "./get-goal-plan";
import { parsePlanSettings } from "./planner/plan-state";
import { refreshPlanSuggestion } from "./refresh-plan-suggestion";

const START = new Date("2020-09-28T12:00:00Z");
const RETURN = new Date("2020-10-01T12:00:00Z");

async function saved(planId: string) {
  return prisma.plan.findUniqueOrThrow({
    include: {
      changes: { orderBy: { createdAt: "asc" } },
      items: { orderBy: { position: "asc" } },
    },
    where: { id: planId },
  });
}

async function daysAwayFixture({
  skills = [{ lessons: 8 }, { lessons: 6 }],
  targetDate,
}: { skills?: Parameters<typeof planLibraryFixture>[0]["skills"]; targetDate?: Date } = {}) {
  const user = await userFixture();
  const library = await planLibraryFixture({ skills });

  const fixture = await unplannedGoalFixture({
    createdAt: START,
    dailyMinutes: 12,
    settings: { startDate: "2020-09-28" },
    targetDate,
    timezone: "UTC",
    userId: user.id,
  });

  await createGoalPlan({ goalId: fixture.goal.id, graph: library.graph });
  await learningProfileFixture({ activeGoalId: fixture.goal.id, userId: user.id });
  mockSession(user.id);
  vi.setSystemTime(RETURN);
  return { ...fixture, library, user };
}

async function startReturningDay({
  away,
  day,
  persona,
  challengesDone = false,
}: {
  challengesDone?: boolean;
  away: number;
  day: number;
  persona: Parameters<typeof seedPersonaCopy>[0]["persona"];
}) {
  const copyKey = randomUUID();

  const copy = await seedPersonaCopy({
    awayDays: away,
    copyKey,
    day,
    email: `away-start-${copyKey}@zoonk.test`,
    persona,
  });

  const user = await prisma.user.findUniqueOrThrow({ where: { id: copy.userId } });
  mockAccountSession({ user });

  const plan = await prisma.plan.findUniqueOrThrow({ where: { goalId: copy.goalId } });

  if (challengesDone) {
    await finishChallengesFixture(plan.id);
    await prisma.goal.update({ data: { dailyMinutes: 60 }, where: { id: copy.goalId } });

    await prisma.plan.update({
      data: {
        settings: {
          ...parsePlanSettings(plan.settings),
          weekdayMinutes: [60, 60, 60, 60, 60, 60, 60],
        },
      },
      where: { id: plan.id },
    });
  }

  const input = { goalId: copy.goalId, timeZone: "UTC" };
  const read = await getTodayView(input);

  if (read.status !== "ready" || read.today.session.status !== "unstarted") {
    throw new Error("Expected the returning learner's unopened day");
  }

  const shown = read.today.session;
  const first = shown.blocks[0];

  if (!first) {
    throw new Error("Expected work on the returning learner's day");
  }

  const opened = await openStudyDay({
    ...input,
    shownDate: shown.localDate.toISOString().slice(0, 10),
    target: { kind: "next", shown: toDayBlockRef(first) },
  });

  if (opened.status !== "opened") {
    throw new Error(`Expected Start to open the day, got ${opened.status}`);
  }

  return { goalId: copy.goalId, opened, shown };
}

describe("the visible Plan after days away, before any learner POST", () => {
  beforeEach(() => {
    vi.useFakeTimers({ toFake: ["Date"] });
    vi.setSystemTime(START);
  });

  afterEach(() => vi.useRealTimers());

  it("shows saved dates and the exact earlier-work list before Start", async () => {
    const fixture = await daysAwayFixture();
    const before = await saved(fixture.plan.id);

    const read = await countDatabaseStatements(async () => ({
      plan: await getGoalPlan(fixture.goal.id),
      today: await getTodayView({ goalId: fixture.goal.id, timeZone: "UTC" }),
    }));

    expect(read.writes).toBe(0);
    await expect(saved(fixture.plan.id)).resolves.toStrictEqual(before);
    expect(read.result.plan.status).toBe("ready");

    if (read.result.plan.status !== "ready") {
      throw new Error("Expected the actual Plan");
    }

    const plan = read.result.plan.plan;

    expect(plan.status).toMatchObject({ kind: "behind", lessons: 8 });

    expect(plan.phases[0]).toMatchObject({
      chapters: [expect.objectContaining({ lessonsTotal: 14, nextDate: "2020-09-28" })],
      lessonsTotal: 14,
      startDate: "2020-09-28",
    });

    expect(
      plan.week.days.filter((day) => day.date < "2020-10-01").flatMap((day) => day.items),
    ).toHaveLength(8);

    expect(plan.week.days.find((day) => day.date === "2020-10-01")?.items).toHaveLength(2);

    expect(read.result.today).toMatchObject({
      status: "ready",
      today: { session: { catchUp: null, freshStart: "welcomeBack", status: "unstarted" } },
    });
  });

  it("settles only on Start, retaining every lesson ID", async () => {
    const fixture = await daysAwayFixture();
    const preview = await getGoalPlan(fixture.goal.id);

    if (preview.status !== "ready") {
      throw new Error("Expected the actual Plan preview");
    }

    const before = await saved(fixture.plan.id);

    const opened = await openStudyDay({
      goalId: fixture.goal.id,
      shownDate: "2020-10-01",
      timeZone: "UTC",
    });

    expect(opened.status).toBe("opened");

    const after = await saved(fixture.plan.id);

    expect(
      after.items
        .filter((item) => item.kind === "lesson")
        .map((item) => item.id)
        .toSorted(),
    ).toStrictEqual(
      before.items
        .filter((item) => item.kind === "lesson")
        .map((item) => item.id)
        .toSorted(),
    );

    expect(after.changes).toContainEqual(
      expect.objectContaining({ kind: "missedDays", status: "applied" }),
    );

    const dates = new Map(
      after.items.map((item) => [item.id, item.scheduledFor?.toISOString().slice(0, 10)]),
    );

    const afterRead = await getGoalPlan(fixture.goal.id);

    if (afterRead.status !== "ready") {
      throw new Error("Expected the saved plan after Start");
    }

    expect(afterRead.plan.week).not.toStrictEqual(preview.plan.week);

    const shown = afterRead.plan.week.days.flatMap((day) => day.items);

    expect(shown.length).toBeGreaterThan(0);

    expect(shown.map((item) => ({ date: item.scheduledFor, id: item.id }))).toStrictEqual(
      shown.map((item) => ({ date: item.id ? dates.get(item.id) : undefined, id: item.id })),
    );
  });

  it("shows the returning exam learner's catch-up before Open and persists that same count", async () => {
    vi.setSystemTime(new Date("2026-10-15T12:00:00Z"));
    const copyKey = randomUUID();

    const copy = await seedPersonaCopy({
      copyKey,
      email: `catch-up-preview-${copyKey}@zoonk.test`,
      persona: "exam",
    });

    const user = await prisma.user.findUniqueOrThrow({ where: { id: copy.userId } });
    const plan = await prisma.plan.findUniqueOrThrow({ where: { goalId: copy.goalId } });
    await finishChallengesFixture(plan.id);
    await prisma.goal.update({ data: { dailyMinutes: 90 }, where: { id: copy.goalId } });

    await prisma.plan.update({
      data: {
        settings: {
          ...parsePlanSettings(plan.settings),
          weekdayMinutes: [90, 90, 90, 90, 90, 90, 90],
        },
      },
      where: { id: plan.id },
    });

    await Promise.all([
      prisma.planItem.updateMany({
        data: { scheduledFor: new Date("2026-10-12T12:00:00Z") },
        where: { kind: "lesson", planId: plan.id, status: "todo" },
      }),
      prisma.studySession.deleteMany({ where: { goalId: copy.goalId } }),
    ]);

    mockAccountSession({ user });

    await finishChallengesFixture(plan.id);

    const input = { goalId: copy.goalId, timeZone: "UTC" };
    const before = await saved(plan.id);

    expect(before.inputVersion).toBe(plan.inputVersion);

    expect(planSummarySchema.parse(before.summary).basis).toMatchObject({
      layoutInputVersion: plan.inputVersion,
      layoutSourceVersion: plan.sourceVersion,
      layoutStudyDay: "2026-10-15",
      planVersion: plan.version,
    });

    const read = await countDatabaseStatements(() => getTodayView(input));

    expect(read.writes).toBe(0);
    await expect(saved(plan.id)).resolves.toStrictEqual(before);

    if (read.result.status !== "ready") {
      throw new Error("Expected the returning learner's actual unopened day");
    }

    expect(read.result.today.session.status).toBe("unstarted");
    expect(read.result.today.session.freshStart).toBeNull();
    expect(read.result.today.session.catchUp?.lessonsLeft).toBeGreaterThan(0);
    expect(read.result.today.session.catchUp?.positions.length).toBeGreaterThan(0);

    const opened = await openStudyDay({ ...input, shownDate: "2026-10-15" });

    expect(opened.status).toBe("opened");

    const after = await getTodayView(input);

    if (after.status !== "ready" || after.today.session.status === "unstarted") {
      throw new Error("Expected the same learner's persisted day");
    }

    expect(after.today.session.freshStart).toBe(read.result.today.session.freshStart);
    expect((read.result.today.earlierWork ?? []).length).toBeGreaterThan(0);

    expect(after.today.progress?.status).toStrictEqual({
      days: 0,
      extraMinutesPerDay: 0,
      kind: "behind",
      lessons: 12,
    });

    const persisted = after.today.session.catchUp;

    if (!persisted || !("blockIds" in persisted)) {
      throw new Error("Expected the same persisted catch-up with real block IDs");
    }

    const { blockIds, ...catchUp } = persisted;

    expect(catchUp.lessonsLeft).toBeGreaterThan(0);

    expect(blockIds).toStrictEqual(
      after.today.session.blocks
        .filter((block) => persisted.positions.includes(block.position))
        .map((block) => block.id),
    );

    await expect(
      prisma.planChange.count({ where: { kind: "missedDays", planId: plan.id } }),
    ).resolves.toBe(1);
  });

  it("saves the onboarding schedule before finding and persisting its time suggestion", async () => {
    const { goal, plan, user } = await daysAwayFixture({
      skills: [{ lessons: 20 }, { lessons: 20 }],
      targetDate: new Date("2020-10-07T00:00:00Z"),
    });

    await expect(
      answerOnboardingQuestion({
        goalId: goal.id,
        input: { dailyMinutes: 15, question: "schedule" },
      }),
    ).resolves.toMatchObject({ status: "saved" });

    const pending = await saved(plan.id);

    expect(planSummarySchema.parse(pending.summary).advice).toMatchObject({
      suggested: null,
      suggestionPending: true,
    });

    await expect(prisma.followUp.findMany({ where: { userId: user.id } })).resolves.toContainEqual(
      expect.objectContaining({
        input: { goalId: goal.id },
        key: goal.id,
        kind: "refreshPlanSuggestion",
      }),
    );

    await expect(getGoalPlan(goal.id)).resolves.toMatchObject({
      plan: { suggestedTime: null },
      status: "ready",
    });

    await refreshPlanSuggestion({ goalId: goal.id, userId: user.id });

    const refreshed = await saved(plan.id);
    const suggested = planSummarySchema.parse(refreshed.summary).advice.suggested;

    expect(suggested).toStrictEqual({ kind: "everything", minutes: 40 });
    expect(refreshed.items).toStrictEqual(pending.items);
    expect(refreshed.version).toBe(pending.version);

    await expect(getGoalPlan(goal.id)).resolves.toMatchObject({
      plan: { suggestedTime: suggested },
      status: "ready",
    });
  });

  it("saves the returning day's time suggestion through the owed refresh after Open", async () => {
    const { goal, plan, user } = await daysAwayFixture({
      skills: [{ lessons: 20 }, { lessons: 20 }],
      targetDate: new Date("2020-10-07T00:00:00Z"),
    });

    vi.setSystemTime(START);
    await refreshPlanSuggestion({ goalId: goal.id, userId: user.id });
    const original = await saved(plan.id);
    const originalSuggestion = planSummarySchema.parse(original.summary).advice.suggested;

    expect(originalSuggestion).toMatchObject({ kind: "everything" });

    await expect(getGoalPlan(goal.id)).resolves.toMatchObject({
      plan: { suggestedTime: originalSuggestion },
      status: "ready",
    });

    vi.setSystemTime(RETURN);
    const read = await countDatabaseStatements(() => getGoalPlan(goal.id));

    expect(read.result).toMatchObject({ plan: { suggestedTime: null }, status: "ready" });
    expect(read.writes).toBe(0);
    await expect(saved(plan.id)).resolves.toStrictEqual(original);

    const opened = await openStudyDay({
      goalId: goal.id,
      shownDate: "2020-10-01",
      timeZone: "UTC",
    });

    if (opened.status !== "opened") {
      throw new Error("Expected Open to have already saved the day");
    }

    const before = await saved(plan.id);

    expect(planSummarySchema.parse(before.summary).advice).toMatchObject({
      suggested: null,
      suggestionPending: true,
    });

    await expect(
      prisma.followUp.findMany({ where: { kind: "refreshPlanSuggestion", userId: user.id } }),
    ).resolves.toMatchObject([{ input: { goalId: goal.id }, key: goal.id }]);

    await expect(getGoalPlan(goal.id)).resolves.toMatchObject({
      plan: { suggestedTime: null },
      status: "ready",
    });

    await refreshPlanSuggestion({ goalId: goal.id, userId: user.id });

    const after = await saved(plan.id);
    const suggested = planSummarySchema.parse(after.summary).advice.suggested;

    expect(suggested).toMatchObject({ kind: "everything" });
    expect(after.items).toStrictEqual(before.items);
    expect(after.version).toBe(before.version);

    await expect(getGoalPlan(goal.id)).resolves.toMatchObject({
      plan: { suggestedTime: suggested },
      status: "ready",
    });
  });

  it("opens the day a learner back from days away was shown, on the first Start", async () => {
    vi.setSystemTime(new Date("2026-11-06T15:00:00Z"));
    const { opened, shown } = await startReturningDay({ away: 7, day: 16, persona: "stocks" });

    expect(opened.session.blocks.map((block) => toDayBlockRef(block))).toStrictEqual(
      shown.blocks.map((block) => toDayBlockRef(block)),
    );

    expect(opened.session.minutes.planned).toBe(shown.minutes.planned);

    expect(opened.session.missions.map(({ kind, total }) => ({ kind, total }))).toStrictEqual(
      shown.missions.map(({ kind, total }) => ({ kind, total })),
    );

    expect(opened.targetStatus).toBe("next");
  });

  it.each([
    { at: "2026-11-06T15:00:00Z", away: 7, day: 16, mock: "left from the days away" },
    { at: "2026-11-08T15:00:00Z", away: 5, day: 9, mock: "dated today" },
  ])(
    "opens an exam learner's day back without a mock $mock, which Start re-dates",
    async (back) => {
      vi.setSystemTime(new Date(back.at));
      const { goalId, opened, shown } = await startReturningDay({ ...back, persona: "exam" });
      const today = new Date(`${back.at.slice(0, 10)}T00:00:00Z`);

      await expect(
        prisma.planItem.count({
          where: { kind: "mock", plan: { goalId }, scheduledFor: { lte: today }, status: "todo" },
        }),
      ).resolves.toBe(0);

      expect(shown.blocks.some((block) => block.checkpoint?.mock)).toBe(false);
      expect(opened.targetStatus).toBe("next");

      expect(opened.session.blocks.map((block) => toDayBlockRef(block))).toStrictEqual(
        shown.blocks.map((block) => toDayBlockRef(block)),
      );
    },
  );

  it.each([
    { away: 4, day: 12, persona: "buddy" as const },
    { away: 7, day: 16, persona: "stocks" as const },
  ])(
    "keeps every lesson $persona opens after days away whole on today in the Plan",
    async (back) => {
      vi.setSystemTime(new Date("2026-11-06T15:00:00Z"));
      const { goalId, opened } = await startReturningDay({ ...back, challengesDone: true });
      const read = await getGoalPlan(goalId);

      if (read.status !== "ready") {
        throw new Error("Expected the Plan after Start");
      }

      const lessonIds = opened.session.blocks.flatMap((block) =>
        block.kind === "learn" && block.planItemId ? [block.planItemId] : [],
      );

      const daysOf = (id: string) =>
        read.plan.week.days.flatMap((day) =>
          day.items.some((item) => item.id === id) ? [day.date] : [],
        );

      expect(lessonIds.length).toBeGreaterThan(0);
      expect(lessonIds.map((id) => daysOf(id))).toStrictEqual(lessonIds.map(() => ["2026-11-06"]));

      await expect(
        prisma.planItem.count({ where: { id: { in: lessonIds }, status: "todo" } }),
      ).resolves.toBe(lessonIds.length);
    },
  );

  it("dates the challenge buddy opens after days away today, with no other challenge today", async () => {
    vi.setSystemTime(new Date("2026-11-08T15:00:00Z"));
    const { goalId, opened } = await startReturningDay({ away: 5, day: 9, persona: "buddy" });
    const today = new Date("2026-11-08T00:00:00Z");

    const held = new Set(
      opened.session.blocks.flatMap((block) => (block.planItemId ? [block.planItemId] : [])),
    );

    expect(opened.session.blocks.some((block) => block.checkpoint?.kind === "boss")).toBe(true);
    expect(opened.targetStatus).toBe("next");

    const items = await prisma.planItem.findMany({
      select: { id: true, kind: true, scheduledFor: true },
      where: { plan: { goalId }, status: "todo" },
    });

    const dateOf = (id: string) =>
      items
        .find((item) => item.id === id)
        ?.scheduledFor?.toISOString()
        .slice(0, 10);

    expect([...held].map((id) => dateOf(id))).toStrictEqual([...held].map(() => "2026-11-08"));

    expect(
      items.filter(
        (item) =>
          ["boss", "checkpoint", "mock"].includes(item.kind) &&
          item.scheduledFor?.getTime() === today.getTime() &&
          !held.has(item.id),
      ),
    ).toStrictEqual([]);
  });

  it("counts newly selected non-exam teaching before Open from the same plan it persists", async () => {
    const fixture = await daysAwayFixture();
    const skill = fixture.library.skills[0];

    if (!skill) {
      throw new Error("Expected the private plan's teaching skill");
    }

    const lesson = await libraryLessonFixture({ estimatedMinutes: 3 });

    await lessonSkillFixture({ lessonId: lesson.id, skillId: skill.id });
    await prisma.$transaction((tx) => markPlansChanged(tx, { planIds: [fixture.plan.id] }));
    const input = { goalId: fixture.goal.id, timeZone: "UTC" };
    const before = await saved(fixture.plan.id);
    const read = await countDatabaseStatements(() => getTodayView(input));

    expect(read.writes).toBe(0);
    await expect(saved(fixture.plan.id)).resolves.toStrictEqual(before);

    const opened = await openStudyDay({ ...input, shownDate: "2020-10-01" });

    expect(opened.status).toBe("opened");

    const after = await getTodayView(input);

    if (read.result.status !== "ready" || after.status !== "ready") {
      throw new Error("Expected both actual plan progress reads");
    }

    expect(after.today.progress).toMatchObject({ lessons: { total: 15 }, measure: "lessons" });
  });

  it("counts the fitted lessons of a requeued stand-in before Open exactly as the writer", async () => {
    const fixture = await daysAwayFixture({ skills: [{ lessons: 2 }, { lessons: 0, size: 6 }] });
    const before = await saved(fixture.plan.id);

    expect(
      before.items.some(
        (item) =>
          item.kind === "lesson" &&
          item.status === "todo" &&
          item.scheduledFor &&
          item.scheduledFor < RETURN,
      ),
    ).toBe(true);

    const input = { goalId: fixture.goal.id, timeZone: "UTC" };
    const read = await countDatabaseStatements(() => getTodayView(input));

    expect(read.writes).toBe(0);
    await expect(saved(fixture.plan.id)).resolves.toStrictEqual(before);

    const opened = await openStudyDay({ ...input, shownDate: "2020-10-01" });

    expect(opened.status).toBe("opened");

    const after = await getTodayView(input);

    if (read.result.status !== "ready" || after.status !== "ready") {
      throw new Error("Expected the actual stand-in plan before and after Open");
    }

    expect(after.today.progress).toMatchObject({ lessons: { total: 8 }, measure: "lessons" });

    await expect(
      prisma.planItem.findFirstOrThrow({
        where: { chapterId: null, kind: "lesson", lessonId: null, planId: fixture.plan.id },
      }),
    ).resolves.toMatchObject({ lessons: 6 });
  });

  it("counts the real null-ID lesson selected for a placement-only plan's first layout", async () => {
    const [user, library] = await Promise.all([
      userFixture(),
      planLibraryFixture({ skills: [{ lessons: 0, size: 1 }, { lessons: 1 }] }),
    ]);

    const settled = library.skills.at(0);
    const lesson = library.lessons.at(0);

    if (!settled || !lesson) {
      throw new Error("Expected the private settled skill and written lesson");
    }

    const { goal, plan } = await unplannedGoalFixture({
      createdAt: START,
      dailyMinutes: 12,
      details: { placementDeclined: true },
      settings: { startDate: "2020-09-28" },
      timezone: "UTC",
      userId: user.id,
    });

    await prisma.plan.update({ data: { graph: library.graph }, where: { id: plan.id } });

    await planItemFixture({
      completedAt: START,
      planId: plan.id,
      skillId: settled.id,
      status: "testedOut",
    });

    await learningProfileFixture({ activeGoalId: goal.id, userId: user.id });
    mockSession(user.id);
    const input = { goalId: goal.id, timeZone: "UTC" };
    const before = await saved(plan.id);
    const read = await countDatabaseStatements(() => getTodayView(input));

    expect(read.writes).toBe(0);
    await expect(saved(plan.id)).resolves.toStrictEqual(before);

    if (read.result.status !== "ready") {
      throw new Error("Expected the actual first-layout preview");
    }

    expect(
      read.result.today.session.blocks.filter((block) => block.kind === "learn"),
    ).toStrictEqual([]);

    const opened = await openStudyDay({ ...input, shownDate: "2020-09-28" });

    expect(opened.status).toBe("opened");

    const after = await getTodayView(input);

    if (after.status !== "ready") {
      throw new Error("Expected the same persisted first day");
    }

    expect(read.result.today.progress).not.toStrictEqual(after.today.progress);
    expect(after.today.progress).toMatchObject({ lessons: { today: 1, total: 2 } });

    expect(after.today.session.blocks.filter((block) => block.kind === "learn")).toStrictEqual([
      expect.objectContaining({
        lessonId: lesson.id,
        planItemId: expect.any(String),
        planItemKey: `lesson:${lesson.id}`,
      }),
    ]);
  });
});
