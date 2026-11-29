import { type GenerationStatus, prisma } from "@zoonk/db";
import { courseFixture } from "@zoonk/testing/fixtures/courses";
import { learningProfileFixture } from "@zoonk/testing/fixtures/learning-profiles";
import { courseChapterFixture } from "@zoonk/testing/fixtures/library-chapters";
import {
  chapterLessonFixture,
  lessonSkillFixture,
  libraryLessonFixture,
} from "@zoonk/testing/fixtures/library-lessons";
import { choiceItemContent, itemFixture } from "@zoonk/testing/fixtures/skills";
import { userFixture } from "@zoonk/testing/fixtures/users";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { mockSession } from "../_test-utils/mock-session";
import { markPlanSourcesChanged } from "../learner/_utils/mark-learner-changed";
import { replanGoalsWaitingOnSkills } from "../library/curriculum/replan-waiting-goals";
import { askForLessons, endLessonsAsk, followWrittenLessons } from "../lookahead/lessons-ask";
import { keepPaceOwn } from "../plans/_test-utils/keep-pace-own";
import { planLibraryFixture, unplannedGoalFixture } from "../plans/_test-utils/plan-library";
import { readSelectedItemFacts } from "../plans/_utils/selected-item-contract";
import { changeGoalPlan } from "../plans/change-goal-plan";
import { createGoalPlan } from "../plans/create-goal-plan";
import { getTodayView } from "../view-models/today/get-today-view";
import { getTodayStudySession } from "./_test-utils/open-today";
import { openTodayView } from "./_test-utils/open-today-view";
import { daysAgo, dueSkillFixture } from "./_test-utils/session-goal";
import { loadDayLessonIds } from "./_test-utils/todays-lessons";
import { openStudyBlock } from "./open-block";

const NOW = new Date("2026-09-30T12:00:00Z");
const A_MINUTE_LATER = new Date("2026-09-30T12:01:00Z");
const TODAY = new Date("2026-09-30T00:00:00Z");
const LANDING = 4;

type Library = Awaited<ReturnType<typeof planLibraryFixture>>;

async function readToday(goalId: string) {
  const result = await getTodayStudySession({ goalId, timeZone: "UTC" });

  if (result.status !== "ready") {
    throw new Error(`Expected a session, got ${result.status}`);
  }

  return result.session;
}

async function setupDayWithStandIn({
  dailyMinutes = 45,
  firstLessons = 2,
  laterLessons = 8,
  outlineStatus = "running",
  standInSize = LANDING,
}: {
  dailyMinutes?: number;
  firstLessons?: number;
  laterLessons?: number;
  outlineStatus?: GenerationStatus;
  standInSize?: number;
} = {}) {
  const [user, course] = await Promise.all([
    userFixture(),
    courseFixture({ outlineStatus, updatedAt: new Date(NOW.getTime() - 1) }),
  ]);

  const library = await planLibraryFixture({
    skills: [
      ...(firstLessons > 0 ? [{ lessons: firstLessons }] : []),
      { lessons: 0, size: standInSize },
      { lessons: laterLessons },
    ],
  });

  const { goal } = await unplannedGoalFixture({
    dailyMinutes,
    details: { answered: ["purpose", "level", "targetDate", "buddy", "placement", "schedule"] },
    primaryCourseId: course.id,
    settings: { startDate: "2026-09-30" },
    timezone: "UTC",
    userId: user.id,
  });

  await Promise.all([
    createGoalPlan({ goalId: goal.id, graph: library.graph }),
    learningProfileFixture({ activeGoalId: goal.id, userId: user.id }),
  ]);

  mockSession(user.id);

  return { course, goal, library };
}

/** A placement tested out every written lesson, so the day holds only practice and nobody outlines its next lessons. */
async function setupPlacedDay() {
  const [user, course] = await Promise.all([
    userFixture(),
    courseFixture({ outlineStatus: "completed", updatedAt: new Date(NOW.getTime() - 1) }),
  ]);

  const library = await planLibraryFixture({
    skills: [{ lessons: 3 }, { builds: 0, lessons: 0, size: 8 }],
  });

  const known = library.skills[0]?.id ?? "";

  const { goal } = await unplannedGoalFixture({
    dailyMinutes: 30,
    details: { answered: ["purpose", "level", "targetDate", "buddy", "placement", "schedule"] },
    primaryCourseId: course.id,
    settings: { startDate: "2026-09-30" },
    timezone: "UTC",
    userId: user.id,
  });

  await Promise.all([
    createGoalPlan({ goalId: goal.id, graph: library.graph }),
    learningProfileFixture({ activeGoalId: goal.id, userId: user.id }),
    itemFixture({ content: choiceItemContent(), skillId: known }),
    dueSkillFixture({ due: daysAgo(-10), skillId: known, userId: user.id }),
  ]);

  await prisma.planItem.updateMany({
    data: { completedAt: NOW, status: "testedOut" },
    where: { lessonId: { not: null }, plan: { goalId: goal.id } },
  });

  mockSession(user.id);

  return { goal };
}

/** A goal with no course of its own, whose second stand-in maps to no course, so nobody can write it. */
async function setupDayWithUnwritableStandIn() {
  const [user, course] = await Promise.all([
    userFixture(),
    courseFixture({ outlineStatus: "completed", updatedAt: new Date(NOW.getTime() - 1) }),
  ]);

  const library = await planLibraryFixture({
    skills: [
      { lessons: 2 },
      { lessons: 0, size: LANDING },
      { lessons: 0, size: LANDING },
      { lessons: 12 },
    ],
  });

  const graph = {
    ...library.graph,
    skills: library.graph.skills.map((skill, index) =>
      index === 1 ? { ...skill, courseIds: [course.id] } : skill,
    ),
  };

  const { goal } = await unplannedGoalFixture({
    dailyMinutes: 30,
    details: { answered: ["purpose", "level", "targetDate", "buddy", "placement", "schedule"] },
    primaryCourseId: null,
    settings: { startDate: "2026-09-30" },
    timezone: "UTC",
    userId: user.id,
  });

  await Promise.all([
    createGoalPlan({ goalId: goal.id, graph }),
    learningProfileFixture({ activeGoalId: goal.id, userId: user.id }),
    courseChapterFixture({ chapterId: library.chapters[0]?.id ?? "", courseId: course.id }),
  ]);

  mockSession(user.id);

  return { course, goal, library };
}

async function landWaitingLessons({
  count = LANDING,
  courseId,
  library,
  replan = true,
}: {
  count?: number;
  courseId: string;
  library: Library;
  /** False leaves the plan as saved before they landed, as a re-plan that lost to another write does. */
  replan?: boolean;
}): Promise<string[]> {
  const [chapter] = library.chapters;
  const skillId = library.skills[1]?.id ?? "";

  const lessons = await Promise.all(
    Array.from({ length: count }, async (_, index) => {
      const lesson = await libraryLessonFixture({
        estimatedMinutes: 3,
        homeChapterId: chapter?.id ?? null,
        title: `Landed lesson ${index + 1} ${crypto.randomUUID()}`,
      });

      await Promise.all([
        chapterLessonFixture({
          chapterId: chapter?.id ?? "",
          lessonId: lesson.id,
          position: 150 + index,
        }),
        lessonSkillFixture({ lessonId: lesson.id, skillId }),
      ]);

      return lesson.id;
    }),
  );

  if (replan) {
    await replanGoalsWaitingOnSkills({ skillIds: [skillId] });
  }

  await prisma.course.update({ data: { outlineStatus: "completed" }, where: { id: courseId } });

  return lessons;
}

function learnLessonIds(session: Awaited<ReturnType<typeof readToday>>): string[] {
  return session.blocks.flatMap((block) =>
    block.kind === "learn" && block.lessonId ? [block.lessonId] : [],
  );
}

describe("today's session the learner was shown", () => {
  beforeEach(async () => {
    vi.useFakeTimers({ toFake: ["Date"] });
    vi.setSystemTime(NOW);
    // Exact allocations use this learner's pace, independent of other tests' completed lessons.
    await keepPaceOwn();
  });

  afterEach(() => {
    vi.restoreAllMocks();
    vi.useRealTimers();
  });

  it("appends lessons landing mid-day before the learner only taps the queued lessons", async () => {
    const { course, goal, library } = await setupDayWithStandIn({ laterLessons: 0 });

    await prisma.lesson.updateMany({
      data: { contentStatus: "completed" },
      where: { id: { in: library.lessons.map((lesson) => lesson.id) } },
    });

    const askedAt = await askForLessons({ goalId: goal.id });
    const saved = await readToday(goal.id);
    const queued = saved.blocks.filter((block) => block.kind === "learn" && block.lessonId);
    expect(queued.length).toBeGreaterThan(1);

    const [first] = queued;

    await expect(
      openStudyBlock({ target: { blockId: first?.id ?? "", kind: "block" }, timeZone: "UTC" }),
    ).resolves.toMatchObject({ opening: { kind: "lesson" }, status: "ready" });

    vi.setSystemTime(A_MINUTE_LATER);
    const landed = await landWaitingLessons({ courseId: course.id, library });
    await followWrittenLessons({ askedAt, goalId: goal.id });

    const afterLanding = await prisma.studySessionBlock.findMany({
      orderBy: { position: "asc" },
      where: { sessionId: saved.id },
    });

    expect(afterLanding.slice(0, saved.blocks.length).map((block) => block.id)).toStrictEqual(
      saved.blocks.map((block) => block.id),
    );

    expect(afterLanding.slice(saved.blocks.length).map((block) => block.lessonId)).toStrictEqual(
      expect.arrayContaining(landed),
    );

    const last = queued.at(-1);

    await expect(
      openStudyBlock({ target: { blockId: last?.id ?? "", kind: "block" }, timeZone: "UTC" }),
    ).resolves.toMatchObject({
      opening: { kind: "lesson", lessonId: last?.lessonId },
      status: "ready",
    });

    await expect(
      prisma.studySessionBlock.findMany({
        orderBy: { position: "asc" },
        where: { sessionId: saved.id },
      }),
    ).resolves.toMatchObject(
      afterLanding.map((block) => ({ id: block.id, lessonId: block.lessonId })),
    );
  });

  it.each([
    { count: 4, laterLessons: 8, ownAsk: false },
    { count: 2, laterLessons: 0, ownAsk: false },
    { count: 4, laterLessons: 0, ownAsk: true },
  ])(
    "shows $count landed lessons on the next read with $laterLessons later lessons and own ask $ownAsk",
    async ({ count, laterLessons, ownAsk }) => {
      const { course, goal, library } = await setupDayWithStandIn({
        laterLessons,
        outlineStatus: ownAsk ? "completed" : "running",
      });

      const opened = await openTodayView({ goalId: goal.id, timeZone: "UTC" });
      const askedAt = ownAsk ? await askForLessons({ goalId: goal.id }) : null;

      if (ownAsk) {
        await prisma.course.update({
          data: { outlineStatus: "running" },
          where: { id: course.id },
        });

        await endLessonsAsk({
          askedAt: askedAt ?? 0,
          goalId: goal.id,
          startedCourseIds: [course.id],
        });
      }

      const waiting = await getTodayView({ goalId: goal.id, timeZone: "UTC" });
      expect(waiting.status === "ready" && waiting.today.session.lessonsComing).toBe(true);

      vi.setSystemTime(A_MINUTE_LATER);
      const landed = await landWaitingLessons({ count, courseId: course.id, library });
      await endLessonsAsk({ askedAt: askedAt ?? 0, goalId: goal.id, startedCourseIds: [] });

      const after = await getTodayView({ goalId: goal.id, timeZone: "UTC" });
      const day = after.status === "ready" ? after.today.session : null;

      expect(day).toMatchObject({ id: opened.today.session.id });

      expect(day?.blocks.map((block) => block.lessonId)).toStrictEqual(
        expect.arrayContaining(landed),
      );

      expect(day?.minutes.planned).toBe(opened.today.session.minutes.planned);
      expect(day?.minutes.left).toBe(opened.today.session.minutes.left);
      expect(day?.lessonsComing).toBe(false);
      expect(day?.lessonsToPrepare).toBe(count < LANDING || laterLessons === 0);

      vi.setSystemTime(new Date("2026-09-30T12:05:00Z"));

      await expect(getTodayView({ goalId: goal.id, timeZone: "UTC" })).resolves.toMatchObject({
        today: { session: { blocks: day?.blocks, lessonsComing: false } },
      });
    },
  );

  it("shows an early chapter's lessons on an opened day, or keeps waiting for them", async () => {
    const { course, goal, library } = await setupDayWithStandIn();
    const opened = await openTodayView({ goalId: goal.id, timeZone: "UTC" });

    expect(opened.today.session.lessonsComing).toBe(true);

    vi.setSystemTime(A_MINUTE_LATER);

    const landed = await landWaitingLessons({ courseId: course.id, library });
    await followWrittenLessons({ askedAt: null, goalId: goal.id });
    await prisma.course.update({ data: { outlineStatus: "running" }, where: { id: course.id } });

    const after = await getTodayView({ goalId: goal.id, timeZone: "UTC" });
    const day = after.status === "ready" ? after.today.session : null;
    const shown = new Set(day?.blocks.map((block) => block.lessonId));

    const landedShown = landed.filter((id) => shown.has(id)).length;

    expect({ landedShown, lessonsComing: day?.lessonsComing }).toMatchObject({
      landedShown: day?.lessonsComing ? landedShown : landed.length,
    });
  });

  it("holds the place of lessons still being outlined, says they're on the way, and keeps every block it showed when they land", async () => {
    const { course, goal, library } = await setupDayWithStandIn();
    const before = await readToday(goal.id);

    const dueToday = await prisma.planItem.findMany({
      where: { lessonId: { not: null }, plan: { goalId: goal.id } },
    });

    const allocated = dueToday.filter(
      (item) =>
        (item.scheduledFor !== null && item.scheduledFor <= TODAY) ||
        readSelectedItemFacts(item.facts)?.days?.some(
          ([date, , raw]) => date === "2026-09-30" && raw > 0,
        ),
    );

    const due = new Set(allocated.map((item) => item.lessonId));

    const spanning = allocated.find(
      (item) => item.scheduledFor !== null && item.scheduledFor > TODAY,
    );

    expect(readSelectedItemFacts(spanning?.facts)?.days).toStrictEqual([
      ["2026-09-30", 2, 2],
      ["2026-10-01", 2, 1],
    ]);

    expect(learnLessonIds(before).length).toBeGreaterThan(0);
    expect(learnLessonIds(before).filter((id) => !due.has(id))).toStrictEqual([]);
    expect(before.lessonsComing).toBe(true);

    vi.setSystemTime(A_MINUTE_LATER);
    const landed = await landWaitingLessons({ courseId: course.id, library });
    const after = await readToday(goal.id);

    expect(after.lessonsComing).toBe(false);
    expect(after.id).toBe(before.id);

    expect(after.blocks.every((block) => block.status === "pending")).toBe(true);
    expect(learnLessonIds(after)).toStrictEqual(expect.arrayContaining(learnLessonIds(before)));
    expect(learnLessonIds(after)).toStrictEqual(expect.arrayContaining(landed));
    expect(after.minutes.planned).toBeLessThanOrEqual(goal.dailyMinutes);
  });

  it("says more lessons are on the way when the stand-in starting in the day is due a day later", async () => {
    const { goal } = await setupDayWithStandIn({ standInSize: 20 });

    const dueToday = await prisma.planItem.count({
      where: { lessonId: null, plan: { goalId: goal.id }, scheduledFor: { lte: TODAY } },
    });

    const today = await readToday(goal.id);

    expect(dueToday).toBe(0);
    expect(learnLessonIds(today).length).toBeGreaterThan(0);
    expect(today.lessonsComing).toBe(true);
  });

  it("fills the day as usual when no one is outlining the lessons it waits for", async () => {
    const { goal, library } = await setupDayWithStandIn({ outlineStatus: "completed" });
    const later = new Set(library.lessons.slice(2).map((lesson) => lesson.id));
    const today = await readToday(goal.id);

    expect(today.lessonsComing).toBe(false);

    const dueToday = await prisma.planItem.findMany({
      where: { lessonId: { not: null }, plan: { goalId: goal.id }, scheduledFor: { lte: TODAY } },
    });

    expect(dueToday.length).toBeGreaterThan(0);

    expect(learnLessonIds(today).some((id) => later.has(id))).toBe(true);
    expect(today.minutes.planned).toBeLessThanOrEqual(goal.dailyMinutes);
  });

  it("says lessons are coming before the day opens only while someone is outlining them", async () => {
    const outlining = await setupDayWithStandIn({ laterLessons: 0 });
    const whileOutlining = await getTodayView({ goalId: outlining.goal.id, timeZone: "UTC" });

    expect(whileOutlining.status === "ready" && whileOutlining.today.session).toMatchObject({
      lessonsComing: true,
      status: "unstarted",
    });

    const idle = await setupDayWithStandIn({ laterLessons: 0, outlineStatus: "completed" });
    const whileIdle = await getTodayView({ goalId: idle.goal.id, timeZone: "UTC" });

    expect(whileIdle.status === "ready" && whileIdle.today.session).toMatchObject({
      lessonsComing: false,
      status: "unstarted",
    });
  });

  it("asks for an empty day's lessons nobody is outlining, and says they're coming once asked", async () => {
    const { goal } = await setupDayWithStandIn({
      firstLessons: 0,
      laterLessons: 0,
      outlineStatus: "completed",
    });

    const before = await getTodayView({ goalId: goal.id, timeZone: "UTC" });

    expect(before.status === "ready" && before.today.session).toMatchObject({
      blocks: [],
      emptyDay: "lessonsToPrepare",
      status: "unstarted",
    });

    const opened = await openTodayView({ goalId: goal.id, timeZone: "UTC" });

    expect(opened.today.session).toMatchObject({ blocks: [], emptyDay: "lessonsToPrepare" });

    await askForLessons({ goalId: goal.id });
    const after = await openTodayView({ goalId: goal.id, timeZone: "UTC" });

    expect(after.today.session).toMatchObject({ blocks: [], emptyDay: "lessonsComing" });
  });

  it("asks for the lessons a day with lessons still holds time for when nobody is writing them", async () => {
    const { goal } = await setupDayWithStandIn({ laterLessons: 0, outlineStatus: "completed" });
    const before = await getTodayView({ goalId: goal.id, timeZone: "UTC" });
    const day = before.status === "ready" ? before.today.session : null;

    expect(day?.blocks.some((block) => block.kind === "learn")).toBe(true);
    expect(day?.minutes.planned).toBe(goal.dailyMinutes);

    expect(day?.blocks.reduce((sum, block) => sum + block.estimatedMinutes, 0)).toBeLessThan(
      goal.dailyMinutes,
    );

    expect(day).toMatchObject({
      lessonsComing: false,
      lessonsToPrepare: true,
      status: "unstarted",
    });

    const opened = await openTodayView({ goalId: goal.id, timeZone: "UTC" });

    expect(opened.today.session).toMatchObject({ lessonsComing: false, lessonsToPrepare: true });

    await askForLessons({ goalId: goal.id });
    const after = await openTodayView({ goalId: goal.id, timeZone: "UTC" });

    expect(after.today.session).toMatchObject({ lessonsComing: true, lessonsToPrepare: false });
  });

  it("asks for the lessons of a long stand-in the day starts though a checkpoint falls due before it ends", async () => {
    const { goal } = await setupDayWithStandIn({
      laterLessons: 0,
      outlineStatus: "completed",
      standInSize: 120,
    });

    const [standIn, checkpoint] = await Promise.all([
      // The plan's last skill is a one-lesson stand-in too: read the long one, which comes first.
      prisma.planItem.findFirstOrThrow({
        orderBy: { position: "asc" },
        where: { kind: "lesson", lessonId: null, plan: { goalId: goal.id } },
      }),
      prisma.planItem.findFirstOrThrow({
        where: { kind: "checkpoint", plan: { goalId: goal.id } },
      }),
    ]);

    const firstAllocation = readSelectedItemFacts(standIn.facts)?.days?.[0];
    expect(firstAllocation?.[0]).toBe("2026-09-30");
    expect(checkpoint.scheduledFor?.getTime()).toBeLessThan(standIn.scheduledFor?.getTime() ?? 0);

    const before = await getTodayView({ goalId: goal.id, timeZone: "UTC" });

    const lessonPlaceholder = { minutes: firstAllocation?.[2], title: standIn.titleSnapshot };

    expect(before.status === "ready" && before.today.session).toMatchObject({
      lessonPlaceholder,
      lessonsComing: false,
      lessonsToPrepare: true,
      status: "unstarted",
    });

    const opened = await openTodayView({ goalId: goal.id, timeZone: "UTC" });

    expect(opened.today.session).toMatchObject({
      lessonPlaceholder,
      lessonsComing: false,
      lessonsToPrepare: true,
    });
  });

  it.each(["completed", "running"] as const)(
    "adds the lessons written since the plan was saved to a short day opened while its outline was %s, once the learner asks",
    async (outlineStatus) => {
      const { course, goal, library } = await setupDayWithStandIn({
        laterLessons: 0,
        outlineStatus,
      });

      const opened = await openTodayView({ goalId: goal.id, timeZone: "UTC" });

      expect(opened.today.session.lessonsComing || opened.today.session.lessonsToPrepare).toBe(
        true,
      );

      const landed = await landWaitingLessons({ courseId: course.id, library, replan: false });
      const askedAt = await askForLessons({ goalId: goal.id });

      await endLessonsAsk({ askedAt: askedAt ?? 0, goalId: goal.id, startedCourseIds: [] });

      const after = await getTodayView({ goalId: goal.id, timeZone: "UTC" });
      const day = after.status === "ready" ? after.today.session : null;

      expect(day?.minutes.planned).toBe(opened.today.session.minutes.planned);
      expect(day?.minutes.left).toBe(opened.today.session.minutes.left);

      expect(day?.blocks.map((block) => block.lessonId)).toStrictEqual(
        expect.arrayContaining(landed),
      );
    },
  );

  it("asks for a practice-only day's lessons nobody is outlining, and says they're coming once asked", async () => {
    const { goal } = await setupPlacedDay();
    const before = await getTodayView({ goalId: goal.id, timeZone: "UTC" });
    const day = before.status === "ready" ? before.today.session : null;

    expect(day?.blocks.length).toBeGreaterThan(0);
    expect(day?.blocks.some((block) => block.kind === "learn")).toBe(false);

    expect(day).toMatchObject({
      lessonsComing: false,
      lessonsToPrepare: true,
      status: "unstarted",
    });

    const opened = await openTodayView({ goalId: goal.id, timeZone: "UTC" });

    expect(opened.today.session).toMatchObject({ lessonsComing: false, lessonsToPrepare: true });

    await askForLessons({ goalId: goal.id });
    const after = await openTodayView({ goalId: goal.id, timeZone: "UTC" });

    expect(after.today.session).toMatchObject({ lessonsComing: true, lessonsToPrepare: false });
  });

  it("stops waiting on an outline nobody has touched for a while", async () => {
    const { course, goal } = await setupDayWithStandIn({
      firstLessons: 0,
      laterLessons: 0,
      outlineStatus: "pending",
    });

    const fresh = await getTodayView({ goalId: goal.id, timeZone: "UTC" });

    await prisma.course.update({
      data: { updatedAt: new Date(NOW.getTime() - 20 * 60_000) },
      where: { id: course.id },
    });

    const stale = await getTodayView({ goalId: goal.id, timeZone: "UTC" });

    expect(fresh.status === "ready" && fresh.today.session.emptyDay).toBe("lessonsComing");
    expect(stale.status === "ready" && stale.today.session.emptyDay).toBe("lessonsToPrepare");
  });

  it("keeps the plan's day and asks for the rest once the outline it waited for ends without its lessons", async () => {
    const { course, goal } = await setupDayWithStandIn({ laterLessons: 16 });
    const before = await readToday(goal.id);

    expect(before.lessonsComing).toBe(true);

    await prisma.course.update({ data: { outlineStatus: "completed" }, where: { id: course.id } });
    const after = await readToday(goal.id);

    const neverWaited = await setupDayWithStandIn({ laterLessons: 16, outlineStatus: "completed" });
    const twin = await readToday(neverWaited.goal.id);

    expect(after.blocks.map((block) => block.id)).toStrictEqual(
      before.blocks.map((block) => block.id),
    );

    expect(
      after.blocks.reduce((sum, block) => sum + block.estimatedMinutes, 0),
    ).toBeLessThanOrEqual(after.minutes.planned);

    expect(after).toMatchObject({
      lessonsComing: false,
      lessonsToPrepare: true,
      minutes: { planned: twin.minutes.planned },
    });
  });

  it("keeps a day a plan change followed within its new allocation once the outline it waited for ends without its lessons", async () => {
    const { course, goal } = await setupDayWithStandIn({ dailyMinutes: 30, laterLessons: 32 });
    const opened = await readToday(goal.id);

    await changeGoalPlan({
      goalId: goal.id,
      input: { operations: [{ kind: "setDailyMinutes", minutes: 45 }], timeZone: "UTC" },
    });

    const before = await prisma.studySession.findUniqueOrThrow({ where: { id: opened.id } });
    const plan = await prisma.plan.findUniqueOrThrow({ where: { goalId: goal.id } });

    await prisma.course.update({ data: { outlineStatus: "completed" }, where: { id: course.id } });

    await endLessonsAsk({
      askedAt: plan.lessonsAskedAt?.getTime() ?? 0,
      goalId: goal.id,
      startedCourseIds: [],
    });

    const after = await readToday(goal.id);

    expect(before.plannedMinutes).toBeGreaterThan(opened.minutes.planned);

    expect(
      after.blocks.reduce((sum, block) => sum + block.estimatedMinutes, 0),
    ).toBeLessThanOrEqual(after.minutes.planned);

    expect(after).toMatchObject({
      lessonsComing: false,
      lessonsToPrepare: true,
      minutes: { planned: before.plannedMinutes },
    });
  });

  it("takes the lessons written for a waiting day within its allocation when Open replans the day", async () => {
    const { course, goal, library } = await setupDayWithStandIn({
      dailyMinutes: 30,
      laterLessons: 12,
      outlineStatus: "completed",
    });

    await askForLessons({ goalId: goal.id });
    await readToday(goal.id);

    const landed = await landWaitingLessons({ courseId: course.id, library, replan: false });
    const plan = await prisma.plan.findUniqueOrThrow({ where: { goalId: goal.id } });

    await prisma.$transaction((tx) => markPlanSourcesChanged(tx, { planIds: [plan.id] }));

    const after = await readToday(goal.id);

    expect(learnLessonIds(after)).toStrictEqual(expect.arrayContaining(landed));

    expect(
      after.blocks.reduce((sum, block) => sum + block.estimatedMinutes, 0),
    ).toBeLessThanOrEqual(after.minutes.planned);
  });

  it.each(["the ask ends", "Open replans the day"])(
    "adds the lessons written for one stand-in while another nobody can write keeps its time, when %s",
    async (end) => {
      const { course, goal, library } = await setupDayWithUnwritableStandIn();
      const askedAt = await askForLessons({ goalId: goal.id });
      const before = await readToday(goal.id);

      expect(before.lessonsComing).toBe(true);

      const landed = await landWaitingLessons({ courseId: course.id, library, replan: false });

      if (end === "the ask ends") {
        await endLessonsAsk({ askedAt: askedAt ?? 0, goalId: goal.id, startedCourseIds: [] });
      } else {
        const plan = await prisma.plan.findUniqueOrThrow({ where: { goalId: goal.id } });
        await prisma.$transaction((tx) => markPlanSourcesChanged(tx, { planIds: [plan.id] }));
      }

      const after = await readToday(goal.id);
      const allocated = await loadDayLessonIds({ goalId: goal.id, today: "2026-09-30" });
      const landedToday = landed.filter((id) => allocated.has(id));

      expect(landedToday.length).toBeGreaterThan(0);
      expect(learnLessonIds(after)).toStrictEqual(expect.arrayContaining(landedToday));

      expect(
        after.blocks.reduce((sum, block) => sum + block.estimatedMinutes, 0),
      ).toBeLessThanOrEqual(after.minutes.planned);
    },
  );

  it("plans what the shown day can't hold on later days, not as work the day left", async () => {
    const { course, goal, library } = await setupDayWithStandIn();
    await readToday(goal.id);
    await landWaitingLessons({ count: LANDING * 3, courseId: course.id, library });
    const today = await readToday(goal.id);
    const held = new Set(learnLessonIds(today));

    const dueToday = await prisma.planItem.findMany({
      where: {
        kind: { in: ["lesson", "chapter"] },
        plan: { goalId: goal.id },
        scheduledFor: { lte: TODAY },
        status: "todo",
      },
    });

    expect(
      dueToday
        .filter((item) => !item.lessonId || !held.has(item.lessonId))
        .map((item) => item.titleSnapshot),
    ).toStrictEqual([]);
  });
});
