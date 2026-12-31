import { db, eq, tables } from "@zoonk/db";
import { builtPlanFixture } from "@zoonk/testing/fixtures/built-plan";
import { goalFixture } from "@zoonk/testing/fixtures/goals";
import { learningEventFixture } from "@zoonk/testing/fixtures/learning-events";
import { libraryLessonFixture } from "@zoonk/testing/fixtures/library-lessons";
import { examBlueprintFixture } from "@zoonk/testing/fixtures/sources";
import { usageRecordsFixture } from "@zoonk/testing/fixtures/usage";
import { userFixture } from "@zoonk/testing/fixtures/users";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { useIsolatedBudgetDay } from "../../_test-utils/isolated-budget-day";
import { mockSession } from "../../_test-utils/mock-session";
import { signInLearner } from "../../_test-utils/sign-in-learner";
import { getUsagePeriodStarts } from "../../entitlements/_utils/usage-periods";
import { GUEST_DAILY_SPEND_BUDGET_MICROS } from "../../entitlements/limits";
import { markPlanRevealed } from "../../goals/mark-plan-revealed";
import { lessonRunFixture } from "../../lesson-player/_test-utils/lesson-run-fixture";
import { EMPTY_BLUEPRINT_CONTENT } from "../../library/exams/empty-blueprint-content";
import { holdBackLessonDraft } from "../../library/generation/hold-back-lesson";
import { requestLessonGenerationFor } from "../../lookahead/request-lesson-generation";
import { getPathOnboarding } from "./get-onboarding";

async function readFirstLesson(goalId: string) {
  const result = await getPathOnboarding({ goalId });
  return result.status === "ready" ? result.onboarding.firstLesson : undefined;
}

async function readLessonOne(goalId: string) {
  const result = await getPathOnboarding({ goalId });

  return result.status === "ready"
    ? { ...result.onboarding.guide.lesson, status: result.onboarding.firstLesson?.status }
    : null;
}

async function waitingGoalFixture({ guest: isGuest = true } = {}) {
  const [guest, lesson] = await Promise.all([
    signInLearner({ guest: isGuest }),
    libraryLessonFixture(),
  ]);

  const goal = await goalFixture({
    generationRunId: "goal-run",
    openingLessonId: lesson.id,
    planRevealedAt: null,
    userId: guest.id,
  });

  return { goal, guest, lesson };
}

const GUEST_HOLD = { limit: { resource: "lessonStart", tier: "guest" }, status: "limitReached" };

describe("a guest's lesson 1", () => {
  beforeEach(async () => {
    vi.useFakeTimers({ toFake: ["Date"] });
    await useIsolatedBudgetDay();
  });

  it.each([
    [
      "they started five lessons, so none is left to play",
      false,
      (userId: string) => usageRecordsFixture({ count: 5, userId }),
    ],
    [
      "their one new lesson was another",
      true,
      (userId: string) => usageRecordsFixture({ count: 1, generated: true, userId }),
    ],
    [
      "all guests spent the day's budget",
      true,
      () =>
        db
          .insert(tables.guestSpendDays)
          .values({
            day: getUsagePeriodStarts(new Date()).day,
            spentMicros: GUEST_DAILY_SPEND_BUDGET_MICROS,
          }),
    ],
  ])("is held instead of being called written when %s", async (_, playsReady, useUp) => {
    const { goal, guest, lesson } = await waitingGoalFixture();
    await useUp(guest.id);

    await expect(
      requestLessonGenerationFor({ lessonId: lesson.id, userId: guest.id }),
    ).resolves.toMatchObject({ status: "refused" });

    await expect(readLessonOne(goal.id)).resolves.toMatchObject({
      hold: { ...GUEST_HOLD, playsReady },
      preparationMinutes: null,
      status: "stopped",
    });
  });

  it("is never held once it's written for them as their fifth, nor when their goal moves to another", async () => {
    const { goal, guest, lesson } = await waitingGoalFixture();
    await usageRecordsFixture({ count: 4, userId: guest.id });

    const written = { hold: null, status: "writing" };
    const ask = (lessonId: string) => requestLessonGenerationFor({ lessonId, userId: guest.id });

    await expect(readLessonOne(goal.id)).resolves.toMatchObject(written);
    await expect(ask(lesson.id)).resolves.toMatchObject({ status: "start" });
    await expect(readLessonOne(goal.id)).resolves.toMatchObject(written);

    const moved = await libraryLessonFixture();

    await db
      .update(tables.goals)
      .set({ openingLessonId: moved.id })
      .where(eq(tables.goals.id, goal.id));

    await expect(readLessonOne(goal.id)).resolves.toMatchObject(written);
    await expect(ask(moved.id)).resolves.toMatchObject({ status: "start" });
  });

  it.each([
    ["a guest whose refusal passed", true],
    ["the account a guest logged in to, refused writing it ahead", false],
  ])("leads %s to the plan, whose start asks for it, once nothing else will", async (_, guest) => {
    const { goal } = await waitingGoalFixture({ guest });
    const plan = await builtPlanFixture({ goalId: goal.id });

    const readWhile = async (preparing: { asked: boolean; running: boolean }) => {
      vi.stubGlobal("zoonkOutlineRunReader", async () => preparing.running);

      await db
        .update(tables.plans)
        .set({ lessonsAskedAt: preparing.asked ? new Date() : null })
        .where(eq(tables.plans.id, plan.id));

      return readLessonOne(goal.id);
    };

    const written = { hold: null, status: "writing" };

    await expect(readWhile({ asked: false, running: true })).resolves.toMatchObject(written);
    await expect(readWhile({ asked: true, running: false })).resolves.toMatchObject(written);

    await expect(readWhile({ asked: false, running: false })).resolves.toMatchObject({
      hold: null,
      status: "stopped",
    });
  });
});

describe(getPathOnboarding, () => {
  it("never offers a booked exam a notice's day: only the day the learner booked is theirs", async () => {
    const user = await userFixture();
    const citation = { passage: "Test dates", sourceId: "notice" };

    const blueprint = await examBlueprintFixture({
      edition: {
        ...EMPTY_BLUEPRINT_CONTENT.edition,
        dates: [{ citation, date: "2099-11-08", kind: "exam", label: "Test day", startTime: null }],
        year: 2099,
      },
    });

    const goal = await goalFixture({
      details: { answered: [], examDay: "booked", examName: blueprint.name },
      examBlueprintId: blueprint.id,
      kind: "exam",
      userId: user.id,
    });

    mockSession(user.id);

    await expect(getPathOnboarding({ goalId: goal.id })).resolves.toMatchObject({
      onboarding: { bookedExam: true, examDays: null, goal: { examDate: null } },
    });
  });

  it("reports the goal's first lesson as writing until its run completes it", async () => {
    const user = await userFixture();

    const [writing, ready, setAside] = await Promise.all([
      libraryLessonFixture({ contentStatus: "running", title: "Why birds sing at dawn" }),
      libraryLessonFixture({ contentStatus: "completed" }),
      libraryLessonFixture({ contentStatus: "failed", setAsideAt: new Date() }),
    ]);

    const [none, ...goals] = await Promise.all(
      [null, writing.id, ready.id, setAside.id].map((openingLessonId) =>
        goalFixture({ details: { answered: [] }, openingLessonId, userId: user.id }),
      ),
    );

    mockSession(user.id);

    await expect(readFirstLesson(none?.id ?? "")).resolves.toBeNull();

    const cover = { line: writing.description, minutes: 4, picture: null };

    await expect(Promise.all(goals.map((goal) => readFirstLesson(goal.id)))).resolves.toStrictEqual(
      [
        { ...cover, id: writing.id, status: "writing", title: "Why birds sing at dawn" },
        { ...cover, id: ready.id, status: "ready", title: ready.title },
        { ...cover, id: setAside.id, status: "stopped", title: setAside.title },
      ],
    );
  });

  it.each([
    ["pending", "writing"],
    ["failed", "stopped"],
  ] as const)(
    "reads persisted %s lesson state without inspecting its run",
    async (contentStatus, expected) => {
      const user = await userFixture();
      const lesson = await libraryLessonFixture({ contentStatus });
      const goal = await goalFixture({ openingLessonId: lesson.id, userId: user.id });
      mockSession(user.id);

      await expect(readFirstLesson(goal.id)).resolves.toMatchObject({ status: expected });
    },
  );

  it("keeps a held-back lesson writing between redrafts", async () => {
    const user = await userFixture();

    const lesson = await libraryLessonFixture({
      contentRunId: "redrafting",
      contentStatus: "running",
    });

    const goal = await goalFixture({ openingLessonId: lesson.id, userId: user.id });
    mockSession(user.id);

    await holdBackLessonDraft({
      lessonId: lesson.id,
      model: "test/fixture",
      problems: [],
      workflowRunId: "redrafting",
    });

    await expect(readFirstLesson(goal.id)).resolves.toMatchObject({ status: "writing" });
  });

  it("leaves only the plan once the learner opened the first lesson, unless they ask to tailor it", async () => {
    const [user, lesson] = await Promise.all([
      userFixture(),
      libraryLessonFixture({ contentStatus: "completed" }),
    ]);

    const goal = await goalFixture({
      details: { answered: [] },
      openingLessonId: lesson.id,
      planRevealedAt: null,
      userId: user.id,
    });

    const readSetup = async (tailor?: boolean) => {
      const result = await getPathOnboarding({ goalId: goal.id, tailor });

      return result.status === "ready"
        ? { canTailor: result.onboarding.canTailor, steps: result.onboarding.steps }
        : null;
    };

    mockSession(user.id);

    // A run of the lesson alone isn't the goal's start: the start that opens it for the goal is.
    await lessonRunFixture({ lessonId: lesson.id, userId: user.id });
    const setup = await readSetup();

    expect(setup).toMatchObject({ canTailor: true, steps: expect.arrayContaining(["level"]) });

    await db
      .update(tables.goals)
      .set({ openingStartedAt: new Date() })
      .where(eq(tables.goals.id, goal.id));

    await expect(readSetup()).resolves.toStrictEqual({ canTailor: true, steps: ["plan"] });
    await expect(readSetup(true)).resolves.toStrictEqual(setup);

    // See plan counts the plan seen before it opens, so its questions are still offered there.
    await builtPlanFixture({ goalId: goal.id });
    await markPlanRevealed(goal.id);

    await expect(readSetup()).resolves.toStrictEqual({ canTailor: true, steps: ["plan"] });
  });

  it("reports the goal's first lesson as done once this learner finished it, not a capsule of it", async () => {
    const [learner, other, lesson] = await Promise.all([
      userFixture(),
      userFixture(),
      libraryLessonFixture({ contentStatus: "completed" }),
    ]);

    const goal = await goalFixture({
      details: { answered: [] },
      openingLessonId: lesson.id,
      userId: learner.id,
    });

    await Promise.all([
      learningEventFixture({ contentIds: { lessonId: lesson.id }, userId: other.id }),
      learningEventFixture({
        contentIds: { lessonId: lesson.id },
        kind: "review",
        lessonKind: "capsule",
        userId: learner.id,
      }),
    ]);

    mockSession(learner.id);

    await expect(readFirstLesson(goal.id)).resolves.toMatchObject({ status: "ready" });

    await learningEventFixture({ contentIds: { lessonId: lesson.id }, userId: learner.id });

    await expect(readFirstLesson(goal.id)).resolves.toMatchObject({ status: "done" });
  });
});
