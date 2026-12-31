import { db, eq, tables } from "@zoonk/db";
import { brandSiteFixture } from "@zoonk/testing/fixtures/brands";
import { goalFixture, planFixture } from "@zoonk/testing/fixtures/goals";
import { playableLessonFixture } from "@zoonk/testing/fixtures/playable-lessons";
import { usageRecordsFixture } from "@zoonk/testing/fixtures/usage";
import { userFixture } from "@zoonk/testing/fixtures/users";
import { MS_PER_HOUR } from "@zoonk/utils/date";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { mockGuestSession, mockSession } from "../_test-utils/mock-session";
import { republishLesson } from "../_test-utils/publish-lesson-version";
import { signInLearner } from "../_test-utils/sign-in-learner";
import { lessonRunFixture } from "../lesson-player/_test-utils/lesson-run-fixture";
import { setupPlayableLesson } from "../lesson-player/_test-utils/playable-lesson-setup";
import { coveredLearner } from "../teams/_test-utils/covered-learner";
import { getAllowance } from "./get-allowance";

const NOW = new Date("2026-09-15T12:00:00Z");
const EARLIER_THIS_MONTH = new Date("2026-09-03T09:00:00Z");
const EMPTY_PLACE = { atMap: false, examples: [], guesses: [], missing: [], samples: [] };

describe(getAllowance, () => {
  beforeEach(() => {
    vi.useFakeTimers({ toFake: ["Date"] });
    vi.setSystemTime(NOW);
  });

  it("shows rolling lesson usage and next eligibility alongside daily resets", async () => {
    const user = await userFixture();

    await Promise.all([
      usageRecordsFixture({ count: 3, createdAt: NOW, userId: user.id }),
      usageRecordsFixture({ count: 1, createdAt: NOW, kind: "mockQuestions", userId: user.id }),
      usageRecordsFixture({ count: 30, createdAt: EARLIER_THIS_MONTH, userId: user.id }),
      goalFixture({ userId: user.id }),
    ]);

    mockSession(user.id);
    const allowance = await getAllowance();

    expect(allowance?.items.map((item) => item.kind)).not.toContain("mockQuestions");

    expect(allowance).toMatchObject({
      activeGoals: { limit: 3, used: 1 },
      examPrep: { includesMockExams: false },
      generatedLessons: null,
      resets: { day: new Date("2026-09-16T00:00:00Z") },
      tier: "free",
    });

    expect(allowance?.items.find((item) => item.kind === "lessonStart")).toStrictEqual({
      availableAt: new Date("2026-10-03T09:00:00Z"),
      dailyLimit: null,
      fairUseDailyLimit: null,
      kind: "lessonStart",
      remaining: 0,
      rollingLimit: 20,
      totalLimit: null,
      usedLast30Days: 33,
      usedToday: 3,
      usedTotal: 33,
    });
  });

  it("shows the call time used today and the rolling window beside the plan's caps", async () => {
    const user = await userFixture();

    await Promise.all([
      usageRecordsFixture({
        count: 1,
        createdAt: NOW,
        kind: "conversation",
        seconds: 60,
        userId: user.id,
      }),
      usageRecordsFixture({
        count: 2,
        createdAt: EARLIER_THIS_MONTH,
        kind: "conversation",
        seconds: 90,
        userId: user.id,
      }),
    ]);

    mockSession(user.id);

    const allowance = await getAllowance();

    expect(allowance?.items.find((item) => item.kind === "conversation")).toMatchObject({
      availableAt: null,
      dailyLimit: 120,
      rollingLimit: 300,
      usedLast30Days: 240,
      usedToday: 60,
    });
  });

  it("shows Plus as fair use with no remaining count", async () => {
    await signInLearner({ plus: true });
    const allowance = await getAllowance();

    expect(allowance).toMatchObject({ examPrep: { includesMockExams: true }, tier: "plus" });

    expect(allowance?.items.find((item) => item.kind === "lessonStart")).toMatchObject({
      dailyLimit: null,
      fairUseDailyLimit: 200,
      remaining: null,
    });
  });

  it("shows a guest's five lessons and one newly generated lesson", async () => {
    const guest = await userFixture();
    await usageRecordsFixture({ count: 1, createdAt: NOW, generated: true, userId: guest.id });

    mockGuestSession(guest.id);
    const allowance = await getAllowance();

    expect(allowance).toMatchObject({ generatedLessons: { limit: 1, used: 1 }, tier: "guest" });

    expect(allowance?.items.find((item) => item.kind === "lessonStart")).toMatchObject({
      remaining: 4,
      totalLimit: 5,
    });
  });

  it("has calls and mock exams for whoever a company they work for pays for", async () => {
    const { user } = await coveredLearner();
    mockSession(user.id);

    await expect(getAllowance()).resolves.toMatchObject({
      examPrep: { includesMockExams: true },
      tier: "plus",
    });
  });

  it("names the tried lesson a guest left halfway", async () => {
    const [left, finished, planned, { answer }] = await Promise.all([
      setupPlayableLesson({ guest: true }),
      playableLessonFixture(),
      playableLessonFixture(),
      brandSiteFixture({ site: { state: "draft" } }),
    ]);

    // A company's course that isn't open yet is its team's, whoever tried it before.
    await db
      .update(tables.courses)
      .set({ isPublished: false })
      .where(eq(tables.courses.id, answer.course.id));

    const run = { userId: left.user.id };
    const goal = await goalFixture(run);
    const hoursAgo = (hours: number) => new Date(NOW.getTime() - hours * MS_PER_HOUR);

    await Promise.all([
      planFixture({ goalId: goal.id, items: [{ lessonId: planned.lesson.id }] }),
      lessonRunFixture({ ...run, lessonId: left.lesson.id, startedAt: hoursAgo(4) }).then(
        ({ id }) =>
          db
            .update(tables.learningEvents)
            .set({ place: { ...EMPTY_PLACE, stepId: left.steps[3]?.id ?? "" } })
            .where(eq(tables.learningEvents.id, id)),
      ),
      lessonRunFixture({
        ...run,
        endedAt: hoursAgo(2),
        lessonId: finished.lesson.id,
        startedAt: hoursAgo(3),
      }),
      lessonRunFixture({ ...run, lessonId: finished.lesson.id, startedAt: hoursAgo(2) }),
      lessonRunFixture({ ...run, lessonId: planned.lesson.id, startedAt: hoursAgo(1) }),
      lessonRunFixture({ ...run, lessonId: answer.lessons[0]?.lesson.id ?? "", startedAt: NOW }),
    ]);

    // A fix that replaces it meanwhile leaves them on the screens they opened.
    await republishLesson({
      language: left.lesson.language,
      lessonId: left.lesson.id,
      steps: left.steps,
    });

    await expect(getAllowance()).resolves.toMatchObject({
      unfinishedLesson: {
        id: left.lesson.id,
        share: 3 / left.steps.length,
        title: left.lesson.title,
      },
    });
  });
});
