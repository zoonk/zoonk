import { randomUUID } from "node:crypto";
import { prisma } from "@zoonk/db";
import { goalFixture, planFixture, planItemFixture } from "@zoonk/testing/fixtures/goals";
import { libraryLessonFixture } from "@zoonk/testing/fixtures/library-lessons";
import {
  studySessionBlockFixture,
  studySessionFixture,
} from "@zoonk/testing/fixtures/study-sessions";
import { userFixture } from "@zoonk/testing/fixtures/users";
import { afterEach, describe, expect, it, vi } from "vitest";
import * as refresh from "../../plans/refresh-goal-path";
import { runOwedSettlements } from "../../sessions/_test-utils/owed-settlements";
import { holdBackLessonDraft } from "./hold-back-lesson";
import { canRedraftLesson, getLessonGenerationState } from "./lesson-generation-state";

/** A day whose only block is a private lesson, which its first held-back draft sets aside. */
async function dayWithPrivateLesson({ startedAt }: { startedAt: Date | null }) {
  const user = await userFixture();
  const workflowRunId = randomUUID();

  const lesson = await libraryLessonFixture({
    contentRunId: workflowRunId,
    contentStatus: "running",
    ownerId: user.id,
  });

  const goal = await goalFixture({ timezone: "UTC", userId: user.id });
  const plan = await planFixture({ goalId: goal.id });

  // Queuing a block makes a day active before anyone starts it.
  const session = await studySessionFixture({
    goalId: goal.id,
    startedAt,
    status: "active",
    userId: user.id,
  });

  await Promise.all([
    planItemFixture({ lessonId: lesson.id, planId: plan.id }),
    studySessionBlockFixture({
      lessonId: lesson.id,
      sessionId: session.id,
      startedAt,
      status: startedAt ? "active" : "pending",
    }),
  ]);

  const setAside = () =>
    holdBackLessonDraft({
      lessonId: lesson.id,
      model: "test/fixture",
      problems: [{ problem: "The answer is incorrect.", screen: 0 }],
      workflowRunId,
    });

  return { session, setAside, user };
}

describe(holdBackLessonDraft, () => {
  afterEach(() => vi.restoreAllMocks());

  it("replays a held-back draft while it is pending its next attempt", async () => {
    const workflowRunId = randomUUID();

    const lesson = await libraryLessonFixture({
      contentRunId: workflowRunId,
      contentStatus: "running",
    });

    const input = { lessonId: lesson.id, model: "test/fixture", problems: [], workflowRunId };
    await holdBackLessonDraft(input);
    await holdBackLessonDraft(input);
    const saved = await prisma.lesson.findUniqueOrThrow({ where: { id: lesson.id } });

    expect(saved.contentStatus).toBe("pending");
    expect(saved.heldBackDrafts).toHaveLength(1);
    expect(canRedraftLesson(await getLessonGenerationState(lesson.id))).toBe(true);
  });

  it("refreshes only changed plans with at most four concurrent refreshes", async () => {
    const user = await userFixture();
    const workflowRunId = randomUUID();

    const lesson = await libraryLessonFixture({
      contentRunId: workflowRunId,
      contentStatus: "running",
      ownerId: user.id,
    });

    const goals = await Promise.all(
      Array.from({ length: 7 }, async (_, index) => {
        const goal = await goalFixture({ userId: user.id });
        const plan = await planFixture({ goalId: goal.id });

        await planItemFixture({
          kind: "lesson",
          lessonId: lesson.id,
          planId: plan.id,
          status: index === 6 ? "done" : "todo",
        });

        return goal;
      }),
    );

    let active = 0;
    let peak = 0;

    const renew = vi.spyOn(refresh, "refreshGoalPath").mockImplementation(async () => {
      active += 1;
      peak = Math.max(peak, active);

      await new Promise<void>((resolve) => {
        setImmediate(resolve);
      });

      active -= 1;
      return { status: "unchanged" };
    });

    await holdBackLessonDraft({
      lessonId: lesson.id,
      model: "test/fixture",
      problems: [],
      workflowRunId,
    });

    expect(renew.mock.calls.map(([input]) => input.goalId).toSorted()).toStrictEqual(
      goals
        .slice(0, 6)
        .map((goal) => goal.id)
        .toSorted(),
    );

    expect(peak).toBeLessThanOrEqual(4);
  });

  it("marks each plan holding the lesson changed content, and none for a run that lost its claim", async () => {
    const workflowRunId = randomUUID();

    const [user, lesson] = await Promise.all([
      userFixture(),
      libraryLessonFixture({ contentRunId: workflowRunId, contentStatus: "running" }),
    ]);

    const goal = await goalFixture({ userId: user.id });
    const plan = await planFixture({ goalId: goal.id });
    await planItemFixture({ lessonId: lesson.id, planId: plan.id });
    const readPlan = () => prisma.plan.findUniqueOrThrow({ where: { id: plan.id } });

    const draft = {
      lessonId: lesson.id,
      model: "test/fixture",
      problems: [{ problem: "The answer is incorrect.", screen: 0 }],
    };

    await expect(
      holdBackLessonDraft({ ...draft, workflowRunId: randomUUID() }),
    ).resolves.toBeNull();

    await expect(readPlan()).resolves.toMatchObject({ inputVersion: plan.inputVersion });

    await expect(holdBackLessonDraft({ ...draft, workflowRunId })).resolves.toMatchObject({
      setAside: false,
    });

    await expect(readPlan()).resolves.toMatchObject({
      inputVersion: plan.inputVersion,
      sourceVersion: plan.sourceVersion + 1,
    });
  });

  it("names the lesson a plan moves on without in the change it records", async () => {
    const user = await userFixture();
    const workflowRunId = randomUUID();

    const lesson = await libraryLessonFixture({
      contentRunId: workflowRunId,
      contentStatus: "running",
      ownerId: user.id,
    });

    const goal = await goalFixture({ userId: user.id });
    const plan = await planFixture({ goalId: goal.id });

    await planItemFixture({
      lessonId: lesson.id,
      planId: plan.id,
      titleSnapshot: "Share dilution",
    });

    await expect(
      holdBackLessonDraft({
        lessonId: lesson.id,
        model: "test/fixture",
        problems: [{ problem: "The answer is incorrect.", screen: 0 }],
        workflowRunId,
      }),
    ).resolves.toStrictEqual({ setAside: true });

    await expect(
      prisma.planChange.findFirstOrThrow({ where: { kind: "coverageChanged", planId: plan.id } }),
    ).resolves.toMatchObject({
      payload: { pathEffect: { lessonsAdded: 0, lessonsRemoved: 1, topics: ["Share dilution"] } },
    });
  });

  it("leaves open a day with queued work that nobody started", async () => {
    const { session, setAside, user } = await dayWithPrivateLesson({ startedAt: null });

    await expect(setAside()).resolves.toStrictEqual({ setAside: true });

    await runOwedSettlements(user.id);

    await expect(
      prisma.studySession.findUniqueOrThrow({ where: { id: session.id } }),
    ).resolves.toMatchObject({ endedAt: null, status: "active" });
  });
});
