import { randomUUID } from "node:crypto";
import { getGoalNext } from "@zoonk/core/stops/get-goal-next";
import { and, countRows, found, prisma } from "@zoonk/db";
import { seedPlus, writeSeed, writeSeedPersonaCopy } from "@zoonk/db/prisma/seed";
import { goalFixture, planFixture } from "@zoonk/testing/fixtures/goals";
import { libraryLessonFixture } from "@zoonk/testing/fixtures/library-lessons";
import { userFixture } from "@zoonk/testing/fixtures/users";
import { MS_PER_DAY } from "@zoonk/utils/date";
import { scopeIdentityKey } from "@zoonk/utils/identity-key";
import { isJsonObject } from "@zoonk/utils/json";
import { getDateInTimeZone, getHourInTimeZone } from "@zoonk/utils/time-zone";
import { beforeAll, describe, expect, it, vi } from "vitest";
import { mockSession } from "../../../../packages/core/src/_test-utils/mock-session";
import { clonePersona, createPersona } from "./personas";
import { countTestLeftovers, findTestLearners, removeTestLearner } from "./test-learners";

vi.mock("@zoonk/core/users/get-session", () => import("@/_test-utils/account-session"));

const NOVEMBER = 10;
const SUNDAY = 0;

function daysBefore(day: Date, timeZone: string): number {
  return Math.round(
    (getDateInTimeZone({ date: new Date(), timeZone }).getTime() - day.getTime()) / MS_PER_DAY,
  );
}

function daysAgo(date: Date, timeZone: string): number {
  return daysBefore(getDateInTimeZone({ date, timeZone }), timeZone);
}

const STUDY_CLOCKS = ["2026-10-18T02:30:00Z", "2026-10-18T03:30:00Z"];

async function atStudyClock(clock: string, check: () => Promise<void>): Promise<void> {
  vi.useFakeTimers({ toFake: ["Date"] });

  try {
    vi.setSystemTime(new Date(clock));
    await check();
  } finally {
    vi.useRealTimers();
  }
}

type LoadedPersona = Awaited<ReturnType<typeof loadPersona>>;

function listSessionDays(persona: LoadedPersona, timeZone: string) {
  return persona.studySessions
    .map((session) => daysBefore(session.localDate, timeZone))
    .toSorted((first, second) => first - second);
}

function listStudyDays(persona: LoadedPersona, timeZone: string) {
  const days = persona.learningEvents.map((event) => daysBefore(event.localDate, timeZone));
  return [...new Set(days)].filter((day) => day > 0).toSorted((first, second) => first - second);
}

async function loadPersona(userId: string) {
  return prisma.orm.public.User.where({ id: userId })
    .include("attempts")
    .include("goals", (goals) => goals.include("plan", (plan) => plan.include("items")))
    .include("learnerSkills")
    .include("learningEvents")
    .include("mistakes")
    .include("progress")
    .include("studySessions")
    .firstOrThrow();
}

function getGoal(persona: Awaited<ReturnType<typeof loadPersona>>) {
  const [goal] = persona.goals;

  if (!goal?.plan) {
    throw new Error(`${persona.email} has no goal with a plan`);
  }

  return { ...goal, plan: goal.plan, timeZone: goal.timezone ?? "UTC" };
}

async function createSource() {
  const copyKey = randomUUID().slice(0, 6);

  const { email, userId } = await writeSeedPersonaCopy(prisma, {
    copyKey,
    email: `persona-pedro-${copyKey}@zoonk.test`,
    persona: "stocks",
  });

  const key = `own-lesson-${randomUUID()}`;

  const lesson = await libraryLessonFixture({
    identityKey: scopeIdentityKey({ key, ownerId: userId }),
    ownerId: userId,
    visibility: "private",
  });

  const item = await prisma.orm.public.PlanItem.where((row) =>
    and(
      row.kind.eq("lesson"),
      row.plan.some((plan) => plan.goal.some((goal) => goal.userId.eq(userId))),
    ),
  )
    .orderBy((row) => row.position.asc())
    .firstOrThrow();

  await found(prisma.orm.public.PlanItem.where({ id: item.id }).updateAll({ lessonId: lesson.id }));

  return { email, key, lesson, userId };
}

async function loadPlan(userId: string) {
  const goal = await prisma.orm.public.Goal.where({ userId })
    .include("plan", (plan) =>
      plan
        .include("changes")
        .include("items", (items) => items.orderBy((row) => row.position.asc())),
    )
    .firstOrThrow();

  const sessions = await prisma.orm.public.StudySession.where({ userId })
    .orderBy((row) => row.localDate.asc())
    .include("blocks", (blocks) => blocks.orderBy((row) => row.position.asc()))
    .all();

  if (!goal.plan) {
    throw new Error(`${userId} has no plan`);
  }

  return { goal, plan: goal.plan, sessions, timeZone: goal.timezone ?? "UTC" };
}

type LoadedPlan = Awaited<ReturnType<typeof loadPlan>>;

function getLocalHour({ goal, timeZone }: LoadedPlan) {
  return getHourInTimeZone({ date: goal.createdAt, timeZone });
}

function getWeekdayMinutes({ plan }: LoadedPlan) {
  return isJsonObject(plan.settings) ? plan.settings.weekdayMinutes : null;
}

function describePlan(
  { plan, sessions }: LoadedPlan,
  {
    days = 0,
    lessonIds = new Map(),
  }: { days?: number; lessonIds?: ReadonlyMap<string, unknown> } = {},
) {
  const later = (date: Date | null) => date && new Date(date.getTime() + days * MS_PER_DAY);
  const lesson = (id: string | null) => (id && lessonIds.get(id)) ?? id;

  return {
    items: plan.items.map((item) => ({
      kind: item.kind,
      lessonId: lesson(item.lessonId),
      position: item.position,
      status: item.status,
      title: item.titleSnapshot,
    })),
    sessions: sessions.map((session) => ({
      blocks: session.blocks.map((block) => ({
        kind: block.kind,
        lessonId: lesson(block.lessonId),
        status: block.status,
      })),
      localDate: later(session.localDate),
    })),
  };
}

describe("persona command", () => {
  beforeAll(async () => {
    await writeSeed(prisma);
  }, 120_000);

  describe(createPersona, () => {
    it("copies Pedro onto a path with the current block's next lesson waiting to be written", async () => {
      const { goalId, opening, userId } = await createPersona({
        name: "pedro",
        state: "lesson-writing",
      });

      mockSession(userId);

      const [{ plan }, result] = await Promise.all([loadPlan(userId), getGoalNext({ goalId })]);
      const next = result.status === "ready" ? result.next : null;

      const stop =
        next?.status === "study" && next.block.stops.find(({ key }) => key === next.nextKey);

      expect(plan.inputsKey).toMatch(/^stages:/u);
      expect(opening).toMatchObject({ id: expect.any(String), kind: "lesson-writing" });
      expect(next).toMatchObject({ status: "study" });
      expect(stop).toMatchObject({ kind: "lesson", lessonId: opening?.id, status: "todo" });

      await expect(
        prisma.orm.public.Lesson.where({ id: opening?.id ?? "" }).first(),
      ).resolves.toMatchObject({ contentStatus: "pending", ownerId: userId });
    });

    it.each(STUDY_CLOCKS)(
      "rewinds a persona to the day its plan was made, before anything after placement (at %s)",
      (clock) =>
        atStudyClock(clock, async () => {
          const { email, userId } = await createPersona({ day: 1, name: "ana" });
          const persona = await loadPersona(userId);
          const goal = getGoal(persona);

          expect(email).toMatch(/^persona-ana-[\da-f]{6}@zoonk\.test$/u);
          expect(daysAgo(goal.createdAt, goal.timeZone)).toBe(0);

          expect(goal.targetDate?.getUTCMonth()).toBe(NOVEMBER);
          expect(goal.targetDate?.getUTCDay()).toBe(SUNDAY);

          expect(
            persona.attempts.map((attempt) => daysAgo(attempt.answeredAt, goal.timeZone)),
          ).toStrictEqual([0, 0, 0, 0]);

          expect(persona.attempts.every((attempt) => attempt.answeredAt <= new Date())).toBe(true);

          expect(goal.plan.items.filter((item) => item.status !== "todo")).toStrictEqual([]);
          expect(persona.mistakes).toStrictEqual([]);
          expect(persona.learningEvents).toStrictEqual([]);
          expect(persona.studySessions).toStrictEqual([]);
        }),
    );

    it("starts the plan earlier, filling the extra days with the persona's usual history", async () => {
      const { userId } = await createPersona({ day: 30, name: "pedro" });
      const persona = await loadPersona(userId);
      const goal = getGoal(persona);

      const oldestStudy = Math.max(
        ...persona.learningEvents.flatMap((event) =>
          event.endedAt ? [daysAgo(event.endedAt, goal.timeZone)] : [],
        ),
      );

      expect(daysAgo(goal.createdAt, goal.timeZone)).toBe(29);
      expect(oldestStudy).toBeGreaterThan(20);

      expect(listSessionDays(persona, goal.timeZone)).toStrictEqual([
        0,
        ...listStudyDays(persona, goal.timeZone),
      ]);
    });

    it.each(STUDY_CLOCKS)(
      "moves the persona into the past when it's been away, so it comes back to missed days (at %s)",
      (clock) =>
        atStudyClock(clock, async () => {
          const { userId } = await createPersona({ awayDays: 5, name: "lucas" });
          const persona = await loadPersona(userId);
          const goal = getGoal(persona);

          expect(daysAgo(goal.createdAt, goal.timeZone)).toBe(18 + 5);

          expect(listSessionDays(persona, goal.timeZone)).toStrictEqual([
            5,
            ...listStudyDays(persona, goal.timeZone).filter((day) => day > 5),
          ]);

          expect(daysAgo(persona.progress?.lastActiveAt ?? new Date(), goal.timeZone)).toBe(5);
        }),
    );

    it("leaves its mocks' own questions and prompts until removing its copy frees them", async () => {
      const { email, userId } = await createPersona({ name: "ana", state: "mock-in-progress" });

      const [uses, admissions] = await Promise.all([
        countRows(prisma.orm.public.MockItemUse.where({ userId })),
        prisma.orm.public.WritingAdmission.where({ userId }).select("itemIds").all(),
      ]);

      const held = uses + admissions.flatMap(({ itemIds }) => itemIds).length;
      const before = await countTestLeftovers();

      await removeTestLearner({ email, emailVerified: true, id: userId, name: "Ana" });
      const after = await countTestLeftovers();

      expect(admissions).not.toHaveLength(0);
      expect(after.mockQuestions - before.mockQuestions).toBe(held);
    });
  });

  describe(clonePersona, () => {
    it("copies a learner's plan, sessions and private lessons under ids of its own", async () => {
      const source = await createSource();
      const clone = await clonePersona({ from: source.email });

      const [original, copy, ownLesson, sourceLesson, accounts] = await Promise.all([
        loadPlan(source.userId),
        loadPlan(clone.userId),
        prisma.orm.public.Lesson.where({ ownerId: clone.userId }).firstOrThrow(),
        prisma.orm.public.Lesson.where({ id: source.lesson.id }).firstOrThrow(),
        countRows(prisma.orm.public.Account.where({ userId: clone.userId })),
      ]);

      expect(clone.movedDays).toBe(0);
      expect(clone.email).toMatch(/^persona-pedro-[\da-f]{6}-[\da-f]{6}@zoonk\.test$/u);

      expect(describePlan(copy)).toStrictEqual(
        describePlan(original, { lessonIds: new Map([[source.lesson.id, ownLesson.id]]) }),
      );

      expect(copy.sessions.length).toBeGreaterThan(0);
      expect(ownLesson.id).not.toBe(source.lesson.id);

      expect(ownLesson.identityKey).toBe(
        scopeIdentityKey({ key: source.key, ownerId: clone.userId }),
      );

      expect(sourceLesson.ownerId).toBe(source.userId);
      expect(accounts).toBe(0);

      const [sourceHistory, copiedHistory] = await Promise.all([
        loadPersona(source.userId),
        loadPersona(clone.userId),
      ]);

      for (const key of [
        "attempts",
        "learnerSkills",
        "learningEvents",
        "mistakes",
        "studySessions",
      ] as const) {
        expect(sourceHistory[key].length).toBeGreaterThan(0);
        expect(copiedHistory[key]).toHaveLength(sourceHistory[key].length);
      }

      const sourceIds = [
        original.goal.id,
        original.plan.id,
        source.lesson.id,
        ...original.plan.items.map((item) => item.id),
        ...original.sessions.flatMap((session) => [
          session.id,
          ...session.blocks.map((block) => block.id),
        ]),
      ];

      const copied = JSON.stringify(copy);

      expect(sourceIds.filter((id) => copied.includes(id))).toStrictEqual([]);
    });

    it("moves every date of a copy that's been away, its study weekdays included", async () => {
      const source = await createSource();
      const { plan } = await loadPlan(source.userId);
      const settings = isJsonObject(plan.settings) ? plan.settings : {};

      await found(
        prisma.orm.public.Plan.where({ id: plan.id }).updateAll({
          settings: { ...settings, weekdayMinutes: [0, 15, 15, 15, 15, 15, 15] },
        }),
      );

      const clone = await clonePersona({ awayDays: 3, from: source.email });

      const [original, copy, progress] = await Promise.all([
        loadPlan(source.userId),
        loadPlan(clone.userId),
        prisma.orm.public.DailyProgress.where({ userId: clone.userId }).all(),
      ]);

      const lessonIds = new Map([[source.lesson.id, expect.any(String)]]);

      expect(clone.movedDays).toBe(-3);

      expect(describePlan(copy, { days: 3, lessonIds })).toStrictEqual(
        describePlan(original, { lessonIds }),
      );

      expect(daysAgo(copy.goal.createdAt, copy.timeZone)).toBe(
        daysAgo(original.goal.createdAt, original.timeZone) + 3,
      );

      expect(getWeekdayMinutes(copy)).toStrictEqual([15, 15, 15, 15, 0, 15, 15]);

      expect(progress.length).toBeGreaterThan(0);

      expect(progress.filter((day) => day.dayOfWeek !== day.date.getUTCDay())).toStrictEqual([]);
    });

    it("puts a copy on a later day and refuses a day before its source's last change", async () => {
      const source = await createSource();
      const later = await clonePersona({ day: 9, from: source.email });

      expect(later.movedDays).toBe(-2);

      await expect(clonePersona({ day: 6, from: source.email })).rejects.toThrow(/day 7 or later/u);

      await expect(clonePersona({ awayDays: 1, day: 9, from: source.email })).rejects.toThrow(
        /--day or --away/u,
      );

      await expect(clonePersona({ from: "nobody@zoonk.test" })).rejects.toThrow(/no learner/u);
    });

    it("keeps the source's Plus or Free by the app's rule unless asked otherwise", async () => {
      const [plusSource, lapsedSource] = await Promise.all([createSource(), createSource()]);

      await Promise.all([
        seedPlus(prisma, { now: new Date(), userId: plusSource.userId }),
        prisma.orm.public.Subscription.create({
          periodEnd: new Date(Date.now() - MS_PER_DAY),
          plan: "plus",
          provider: "apple",
          providerSubscriptionId: randomUUID(),
          referenceId: lapsedSource.userId,
          status: "active",
          userId: lapsedSource.userId,
        }),
      ]);

      const [plus, lapsed, free] = await Promise.all([
        clonePersona({ from: plusSource.email }),
        clonePersona({ from: lapsedSource.email }),
        clonePersona({ from: plusSource.email, plus: false }),
      ]);

      const counts = await Promise.all(
        [plus, lapsed, free].map(({ userId }) =>
          countRows(prisma.orm.public.Subscription.where({ referenceId: userId })),
        ),
      );

      expect(counts).toStrictEqual([1, 0, 0]);
    });

    it("gives a copy the plan and time zone asked for, at the same local times", async () => {
      const source = await createSource();

      const [plus, free] = await Promise.all([
        clonePersona({ awayDays: 2, from: source.email, plus: true, timeZone: "Asia/Tokyo" }),
        clonePersona({ from: source.email, plus: false }),
      ]);

      const [plusCount, freeCount, original, copy] = await Promise.all([
        countRows(
          prisma.orm.public.Subscription.where({ referenceId: plus.userId, status: "active" }),
        ),
        countRows(prisma.orm.public.Subscription.where({ referenceId: free.userId })),
        loadPlan(source.userId),
        loadPlan(plus.userId),
      ]);

      expect([plusCount, freeCount]).toStrictEqual([1, 0]);
      expect(copy.timeZone).toBe("Asia/Tokyo");
      expect(getLocalHour(copy)).toBe(getLocalHour(original));

      expect(daysAgo(copy.goal.createdAt, copy.timeZone)).toBe(
        daysAgo(original.goal.createdAt, original.timeZone) + 2,
      );
    });

    it("removes a copy without touching its source, and keeps onboarded sources", async () => {
      const source = await createSource();
      const clone = await clonePersona({ from: source.email });
      const before = await loadPlan(source.userId);

      await removeTestLearner({
        email: clone.email,
        emailVerified: true,
        id: clone.userId,
        name: "Clone",
      });

      const [after, sourceLesson, cloneRows] = await Promise.all([
        loadPlan(source.userId),
        prisma.orm.public.Lesson.where({ id: source.lesson.id }).first(),
        countRows(prisma.orm.public.Goal.where({ userId: clone.userId })),
      ]);

      expect(after).toStrictEqual(before);
      expect(sourceLesson?.ownerId).toBe(source.userId);
      expect(cloneRows).toBe(0);

      const onboarded = await userFixture({ email: `onboarded-sofia-${randomUUID()}@zoonk.test` });
      const goal = await goalFixture({ timezone: "America/Sao_Paulo", userId: onboarded.id });
      await planFixture({ goalId: goal.id });

      const [learners, copy] = await Promise.all([
        findTestLearners(),
        clonePersona({ from: onboarded.email }),
      ]);

      expect(learners.map((learner) => learner.email)).not.toContain(onboarded.email);
      expect(copy.email).toMatch(/^persona-sofia-[\da-f-]+-[\da-f]{6}@zoonk\.test$/u);
    });
  });
});
