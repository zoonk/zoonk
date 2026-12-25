import { db, eq, foundRow, matching, tables } from "@zoonk/db";
import { courseFixture } from "@zoonk/testing/fixtures/courses";
import { goalFixture, planFixture, plannedSkills } from "@zoonk/testing/fixtures/goals";
import { mistakeFixture } from "@zoonk/testing/fixtures/learner";
import { learningEventFixture } from "@zoonk/testing/fixtures/learning-events";
import { learningProfileFixture } from "@zoonk/testing/fixtures/learning-profiles";
import {
  courseChapterFixture,
  libraryChapterFixture,
} from "@zoonk/testing/fixtures/library-chapters";
import { libraryLessonFixture } from "@zoonk/testing/fixtures/library-lessons";
import { dailyProgressFixtureMany } from "@zoonk/testing/fixtures/progress";
import { choiceItemContent, itemFixture, skillFixture } from "@zoonk/testing/fixtures/skills";
import {
  studySessionBlockFixture,
  studySessionFixture,
} from "@zoonk/testing/fixtures/study-sessions";
import { userFixture } from "@zoonk/testing/fixtures/users";
import { countDatabaseStatements } from "@zoonk/testing/statement-counter";
import { MS_PER_DAY } from "@zoonk/utils/date";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { linkGuestAccount } from "../../../../auth/src/guests/link-guest-account";
import {
  companyLearner,
  companyLesson,
  payingCompany,
  setAiPrice,
} from "../../_test-utils/company-learner";
import { mockAccountSession } from "../../_test-utils/mock-session";
import { mistakeListInputSchema } from "../../mistakes/contract";
import { listCurrentUserMistakes } from "../../mistakes/list-current-user-mistakes";
import { PATH_NOW, pathGoalFixture } from "../../stops/_test-utils/path-goal";
import { startedStop } from "../../stops/_test-utils/play-stop";
import { learnerGoalFixture } from "../_test-utils/learner-goal";
import { getLearnerSummary } from "./get-learner-summary";

const NOW = new Date("2026-03-10T12:00:00.000Z");
const TODAY = new Date("2026-03-10T00:00:00.000Z");
const YESTERDAY = new Date("2026-03-09T00:00:00.000Z");
const SIGNED_IN_AT = new Date("2026-03-01T08:00:00.000Z");
const SESSION_ENDS_AT = new Date("2026-04-01T08:00:00.000Z");

type User = Awaited<ReturnType<typeof userFixture>>;

function signIn(user: User, { isAnonymous = false }: { isAnonymous?: boolean } = {}) {
  mockAccountSession({ expiresAt: SESSION_ENDS_AT, isAnonymous, signedInAt: SIGNED_IN_AT, user });
}

async function readGoalCompanies() {
  const summary = await getLearnerSummary();
  return new Map(summary?.goals.map(({ company, id }) => [id, company]));
}

async function learnerWithGoal(attrs: Partial<Parameters<typeof goalFixture>[0]> = {}) {
  const user = await userFixture();
  const goal = await goalFixture({ timezone: "UTC", userId: user.id, ...attrs });
  await learningProfileFixture({ activeGoalId: goal.id, userId: user.id });
  signIn(user);
  return { goal, user };
}

describe(getLearnerSummary, () => {
  beforeEach(() => {
    vi.useFakeTimers({ toFake: ["Date"] });
    vi.setSystemTime(NOW);
  });

  afterEach(() => {
    vi.useRealTimers();
    vi.unstubAllEnvs();
  });

  it("opens the guest's lesson and mistakes after sign-up without a goal", async () => {
    const [account, guest, lesson, skill] = await Promise.all([
      userFixture(),
      userFixture(),
      libraryLessonFixture(),
      skillFixture(),
    ]);

    const item = await itemFixture({ content: choiceItemContent(), skillId: skill.id });

    await Promise.all([
      db.update(tables.users).set({ isAnonymous: true }).where(eq(tables.users.id, guest.id)),
      learningEventFixture({
        contentIds: { lessonId: lesson.id },
        endedAt: NOW,
        lessonKind: "library",
        userId: guest.id,
      }),
      mistakeFixture({ itemId: item.id, skillId: skill.id, userId: guest.id }),
    ]);

    signIn(account);

    await expect(getLearnerSummary()).resolves.toMatchObject({
      places: { lessons: false, mistakes: false },
    });

    await linkGuestAccount({ account, guestUserId: guest.id });

    await expect(getLearnerSummary()).resolves.toMatchObject({
      activeGoalId: null,
      places: { lessons: true, mistakes: true },
    });
  });

  it("offers speaking outside exam formats without saying how much call time is left", async () => {
    await learnerWithGoal({ kind: "language", targetLanguage: "ja" });

    const summary = await getLearnerSummary();

    expect(summary?.places).toMatchObject({ speaking: true });
    expect(summary?.places).not.toHaveProperty("callSecondsLeft");
  });

  it("names the active goal's next stop, the same once it's started", async () => {
    vi.setSystemTime(PATH_NOW);
    const { goal, lessons, user } = await pathGoalFixture();
    signIn(user);

    const stopKey = `lesson:${lessons[0]?.id}`;
    const before = await getLearnerSummary();

    expect(before?.next).toStrictEqual({
      key: stopKey,
      kind: "lesson",
      minutes: null,
      number: null,
      title: lessons[0]?.title,
    });

    await startedStop({ goalId: goal.id, stopKey });

    await expect(getLearnerSummary()).resolves.toMatchObject({ next: before?.next });
  });

  it("names the company a goal was started with, and when its lessons are back", async () => {
    setAiPrice();

    const [open, full] = await Promise.all([payingCompany(), payingCompany({ limit: 49.35 })]);
    const lesson = await companyLesson({ organizationId: full.organizationId });

    const { goal, user } = await companyLearner({
      lessonIds: [lesson.id],
      organizationId: full.organizationId,
    });

    const [own, other] = await Promise.all([
      goalFixture({ timezone: "UTC", userId: user.id }),
      goalFixture({ organizationId: open.organizationId, timezone: "UTC", userId: user.id }),
      db
        .insert(tables.brandPeople)
        .values({ consentedAt: NOW, organizationId: open.organizationId, userId: user.id })
        .returning()
        .then(foundRow),
    ]);

    signIn(user);

    const { name, slug } = full.organization;
    const backAt = full.subscription.periodEnd?.getTime();

    await expect(readGoalCompanies()).resolves.toStrictEqual(
      new Map([
        [own.id, null],
        [goal.id, { color: "#2f6f4f", lessonsBackAt: backAt, logo: null, name, slug }],
        [other.id, expect.objectContaining({ lessonsBackAt: null, name: open.organization.name })],
      ]),
    );

    // A job's plan the company doesn't pay for was never on its bill.
    const opening = foundRow(
      await db
        .insert(tables.brandOpenings)
        .values({
          applyUrl: "https://halden.example/apply",
          organizationId: full.organizationId,
          slug: "mechanic",
          title: "Mechanic",
        })
        .returning(),
    );

    await db
      .update(tables.goals)
      .set({ brandOpeningId: opening.id })
      .where(eq(tables.goals.id, goal.id));

    const unpaid = await readGoalCompanies();

    expect(unpaid.get(goal.id)).toMatchObject({ lessonsBackAt: null, name });

    await db
      .update(tables.brandSites)
      .set({ removedAt: NOW })
      .where(eq(tables.brandSites.organizationId, full.organizationId));

    const removed = await readGoalCompanies();

    expect(removed.get(goal.id)).toBeNull();
  });

  it("reads a guest's identity, tier and sound choice without writing", async () => {
    const user = await userFixture();
    await learningProfileFixture({ soundsEnabled: false, userId: user.id });
    signIn(user, { isAnonymous: true });

    const counts = await countDatabaseStatements(() => getLearnerSummary());

    expect(counts.result).toMatchObject({
      identity: { isAnonymous: true },
      soundsEnabled: false,
      tier: "guest",
    });

    expect(counts.writes).toBe(0);
  });

  it("lists Mind maps for every learner, with no goal, only explanations or only a language", async () => {
    const withoutGoal = await userFixture();
    signIn(withoutGoal);
    const nothing = await getLearnerSummary();

    const explaining = await userFixture();
    await goalFixture({ kind: "explain", userId: explaining.id });
    signIn(explaining);
    const explanations = await getLearnerSummary();

    await learnerWithGoal({ kind: "language", targetLanguage: "es" });
    const language = await getLearnerSummary();

    expect(
      [nothing, explanations, language].map((summary) => summary?.places.mindMaps),
    ).toStrictEqual([true, true, true]);
  });

  it("gives the level of the next lesson in the course a goal follows, which a course's page opens", async () => {
    const [course, beginner, intermediate, advanced] = await Promise.all([
      courseFixture({ isPublished: true }),
      libraryChapterFixture({ level: "beginner" }),
      libraryChapterFixture({ level: "intermediate" }),
      skillFixture({ level: "advanced" }),
    ]);

    await Promise.all([
      courseChapterFixture({
        chapterId: beginner.id,
        courseId: course.id,
        level: "beginner",
        position: 0,
      }),
      courseChapterFixture({
        chapterId: intermediate.id,
        courseId: course.id,
        level: "intermediate",
        position: 0,
      }),
    ]);

    const { goal, user } = await learnerWithGoal({ primaryCourseId: course.id });

    const plan = await planFixture({
      goalId: goal.id,
      items: [
        { chapterId: beginner.id, status: "testedOut" },
        { chapterId: intermediate.id },
        { skillId: advanced.id },
      ],
    });

    await goalFixture({ kind: "explain", primaryCourseId: course.id, userId: user.id });

    const first = await getLearnerSummary();

    expect(first?.goals.map((entry) => entry.courseLevel)).toStrictEqual(["intermediate", null]);

    expect(first?.goals.map((entry) => entry.courseChapterId)).toStrictEqual([
      intermediate.id,
      null,
    ]);

    await db
      .update(tables.planItems)
      .set({ status: "done" })
      .where(matching.planItems({ chapterId: intermediate.id, planId: plan.id }));

    const later = await getLearnerSummary();

    expect(later?.goals[0]).toMatchObject({ courseChapterId: null, courseLevel: "advanced" });
  });

  it("takes the level only from the course the goal follows, never from another course in its plan", async () => {
    const [primary, other, otherChapter, primaryChapter, otherSkill, standInSkill] =
      await Promise.all([
        courseFixture({ isPublished: true }),
        courseFixture({ isPublished: true }),
        libraryChapterFixture({ level: "beginner" }),
        libraryChapterFixture({ level: "intermediate" }),
        skillFixture({ level: "beginner" }),
        skillFixture({ level: "beginner" }),
      ]);

    await Promise.all([
      courseChapterFixture({
        chapterId: otherChapter.id,
        courseId: other.id,
        level: "beginner",
        position: 0,
      }),
      courseChapterFixture({
        chapterId: primaryChapter.id,
        courseId: primary.id,
        level: "intermediate",
        position: 0,
      }),
    ]);

    const { goal } = await learnerWithGoal({ primaryCourseId: primary.id });

    await planFixture({
      goalId: goal.id,
      graph: {
        skills: [
          {
            area: null,
            courseIds: [other.id],
            lessons: 1,
            name: standInSkill.name,
            round: 0,
            skillId: standInSkill.id,
            weight: null,
          },
        ],
      },
      items: [
        { skillId: standInSkill.id },
        { chapterId: otherChapter.id, skillId: otherSkill.id },
        { chapterId: primaryChapter.id },
      ],
    });

    const summary = await getLearnerSummary();

    expect(summary?.goals[0]?.courseLevel).toBe("intermediate");
  });

  it("names no course for a paused goal or an explanation, which a course's page starts again", async () => {
    const course = await courseFixture({ isPublished: true });
    const { user } = await learnerWithGoal({ primaryCourseId: course.id, status: "paused" });
    await goalFixture({ kind: "explain", primaryCourseId: course.id, userId: user.id });

    const summary = await getLearnerSummary();

    expect(summary?.goals.map((goal) => goal.courseId)).toStrictEqual([null, null]);
  });

  it("reads the day in the goal's own zone", async () => {
    vi.setSystemTime(new Date("2026-03-10T01:15:00.000Z"));
    const { goal, user } = await learnerWithGoal({ timezone: "America/Los_Angeles" });

    const [local] = await Promise.all([
      studySessionFixture({ goalId: goal.id, localDate: YESTERDAY, userId: user.id }),
      studySessionFixture({ goalId: goal.id, localDate: TODAY, userId: user.id }),
    ]);

    await studySessionBlockFixture({ sessionId: local.id });

    await dailyProgressFixtureMany([
      { date: YESTERDAY, lessonsCompleted: 0, timeSpentSeconds: 120, userId: user.id },
      { date: TODAY, lessonsCompleted: 1, timeSpentSeconds: 0, userId: user.id },
    ]);

    await expect(getLearnerSummary()).resolves.toMatchObject({
      buddy: { studiedToday: false },
      timeZone: "America/Los_Angeles",
    });

    await expect(getLearnerSummary("UTC")).resolves.toMatchObject({
      buddy: { studiedToday: true },
      timeZone: "America/Los_Angeles",
    });
  });

  it.each([
    { daysLeft: 0, targetDate: YESTERDAY },
    { daysLeft: null, targetDate: new Date("2026-03-08T00:00:00.000Z") },
  ])(
    "returns $daysLeft days left for target date $targetDate in the goal's zone",
    async ({ daysLeft, targetDate }) => {
      vi.setSystemTime(new Date("2026-03-10T01:30:00.000Z"));
      const { goal } = await learnerWithGoal({ targetDate, timezone: "America/Sao_Paulo" });

      await expect(getLearnerSummary()).resolves.toMatchObject({
        goals: [{ daysLeft, id: goal.id }],
      });
    },
  );

  it("refreshes at an inactive goal's midnight until its deadline passes", async () => {
    const { goal: activeGoal, user } = await learnerWithGoal();

    const inactiveGoal = await goalFixture({
      status: "paused",
      targetDate: TODAY,
      timezone: "Asia/Tokyo",
      userId: user.id,
    });

    const inactiveMidnight = new Date("2026-03-10T15:00:00.000Z");

    await expect(getLearnerSummary()).resolves.toMatchObject({
      goals: [
        { daysLeft: null, id: activeGoal.id },
        { daysLeft: 0, id: inactiveGoal.id },
      ],
      nextChangeAt: inactiveMidnight.getTime(),
    });

    vi.setSystemTime(inactiveMidnight);

    await expect(getLearnerSummary()).resolves.toMatchObject({
      goals: [
        { daysLeft: null, id: activeGoal.id },
        { daysLeft: null, id: inactiveGoal.id },
      ],
      nextChangeAt: new Date("2026-03-11T00:00:00.000Z").getTime(),
    });
  });

  it("never reads another learner's goal picked as active", async () => {
    const { user } = await learnerWithGoal();
    const other = await userFixture();
    const goal = await goalFixture({ timezone: "UTC", userId: other.id });
    const day = await studySessionFixture({ goalId: goal.id, localDate: TODAY, userId: other.id });
    await studySessionBlockFixture({ sessionId: day.id });

    await db
      .update(tables.userLearningProfiles)
      .set({ activeGoalId: goal.id })
      .where(eq(tables.userLearningProfiles.userId, user.id));

    await expect(getLearnerSummary()).resolves.toMatchObject({
      activeGoalId: null,
      missions: null,
    });
  });
});

const LOCAL_MIDNIGHT = new Date("2026-03-10T03:00:00.000Z");

async function learnerWithPlannedGoal() {
  const user = await userFixture();
  const fixture = await learnerGoalFixture({ rounds: [2], userId: user.id });

  await Promise.all([
    db
      .update(tables.goals)
      .set({ timezone: "America/Sao_Paulo" })
      .where(eq(tables.goals.id, fixture.goal.id)),
    learningProfileFixture({ activeGoalId: fixture.goal.id, userId: user.id }),
  ]);

  signIn(user);
  return { ...fixture, user };
}

async function notebookReady(goalId: string) {
  const notebook = await listCurrentUserMistakes(mistakeListInputSchema.parse({ goalId }));
  return notebook.status === "ready" ? notebook.availability.ready : null;
}

describe("the summary's ready mistakes", () => {
  beforeEach(() => {
    vi.useFakeTimers({ toFake: ["Date"] });
    vi.setSystemTime(NOW);
  });

  afterEach(() => {
    vi.useRealTimers();
  });

  it("lists the notebook when it has a mistake ready, without writing", async () => {
    const { goal, items, skills, user } = await learnerWithPlannedGoal();
    const [elsewhere, other] = await Promise.all([skillFixture(), userFixture()]);
    const outsideItem = await itemFixture({ content: choiceItemContent(), skillId: elsewhere.id });
    const otherGoal = await goalFixture({ userId: user.id });

    await planFixture({ goalId: otherGoal.id, graph: { skills: plannedSkills([elsewhere]) } });

    await Promise.all([
      mistakeFixture({
        createdAt: new Date(LOCAL_MIDNIGHT.getTime() - 1000),
        itemId: items[0]?.id,
        skillId: skills[0]?.id,
        userId: user.id,
      }),
      mistakeFixture({
        createdAt: YESTERDAY,
        itemId: items[2]?.id,
        skillId: skills[1]?.id,
        userId: user.id,
      }),
      mistakeFixture({
        createdAt: LOCAL_MIDNIGHT,
        itemId: items[0]?.id,
        skillId: skills[0]?.id,
        userId: user.id,
      }),
      mistakeFixture({
        createdAt: YESTERDAY,
        itemId: items[0]?.id,
        skillId: skills[0]?.id,
        status: "fixed",
        userId: user.id,
      }),
      mistakeFixture({
        createdAt: YESTERDAY,
        itemId: outsideItem.id,
        skillId: elsewhere.id,
        userId: user.id,
      }),
      mistakeFixture({
        createdAt: YESTERDAY,
        itemId: items[0]?.id,
        skillId: skills[0]?.id,
        userId: other.id,
      }),
      mistakeFixture({ createdAt: YESTERDAY, skillId: skills[0]?.id, userId: user.id }),
    ]);

    const counts = await countDatabaseStatements(() => getLearnerSummary());

    expect(counts.result?.places.mistakes).toBe(true);
    await expect(notebookReady(goal.id)).resolves.toBe(3);
    expect(counts.writes).toBe(0);
  });

  it("keeps today's mistake ready through the allowance reset and local midnight", async () => {
    const { goal, items, skills, user } = await learnerWithPlannedGoal();

    await mistakeFixture({
      createdAt: LOCAL_MIDNIGHT,
      itemId: items[0]?.id,
      skillId: skills[0]?.id,
      userId: user.id,
    });

    const today = await getLearnerSummary();
    const allowanceResets = new Date("2026-03-11T00:00:00.000Z");
    const nextMidnight = new Date(LOCAL_MIDNIGHT.getTime() + MS_PER_DAY);

    expect(today).toMatchObject({
      nextChangeAt: allowanceResets.getTime(),
      places: { mistakes: true },
    });

    vi.setSystemTime(allowanceResets);

    await expect(getLearnerSummary()).resolves.toMatchObject({
      nextChangeAt: nextMidnight.getTime(),
      places: { mistakes: true },
    });

    vi.setSystemTime(nextMidnight);

    await expect(getLearnerSummary()).resolves.toMatchObject({ places: { mistakes: true } });
    await expect(notebookReady(goal.id)).resolves.toBe(1);
  });
});
