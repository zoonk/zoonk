import { randomUUID } from "node:crypto";
import { type Filter, db, eq, foundRow, matching, tables } from "@zoonk/db";
import { goalFixture, planFixture, planItemFixture } from "@zoonk/testing/fixtures/goals";
import { learnerSkillFixture } from "@zoonk/testing/fixtures/learner";
import { learningEventFixture } from "@zoonk/testing/fixtures/learning-events";
import { learningProfileFixture } from "@zoonk/testing/fixtures/learning-profiles";
import {
  heldBackDraftFixture,
  libraryLessonFixture,
} from "@zoonk/testing/fixtures/library-lessons";
import { playableLessonFixture } from "@zoonk/testing/fixtures/playable-lessons";
import { skillFixture } from "@zoonk/testing/fixtures/skills";
import { usageRecordsFixture } from "@zoonk/testing/fixtures/usage";
import { userFixture } from "@zoonk/testing/fixtures/users";
import { headers } from "next/headers";
import { describe, expect, it, vi } from "vitest";
import { freezeClock } from "../_test-utils/frozen-clock";
import { mockGuestSession, mockSession } from "../_test-utils/mock-session";
import { signInLearner } from "../_test-utils/sign-in-learner";
import { getAllowance } from "../entitlements/get-allowance";
import { getDailySpendBudgetMicros, getEstimatedCostMicros } from "../entitlements/limits";
import { startLibraryLesson } from "../lesson-player/start-library-lesson";
import { holdBackLessonDraft } from "../library/generation/hold-back-lesson";
import {
  getLessonGenerationStates,
  releaseStaleLessonClaims,
} from "../library/generation/lesson-generation-state";
import { getLessonWaitingState } from "./get-lesson-waiting-state";
import { requestLessonGeneration, requestLessonGenerationFor } from "./request-lesson-generation";

async function learnerWithPlan() {
  const user = await userFixture();
  const goal = await goalFixture({ userId: user.id });

  const [plan] = await Promise.all([
    planFixture({ goalId: goal.id }),
    learningProfileFixture({ activeGoalId: goal.id, userId: user.id }),
  ]);

  return { goal, plan, user };
}

async function failWriting(lessonId: string) {
  const staleRunId = randomUUID();

  await db
    .update(tables.lessons)
    .set({ contentRunId: staleRunId, contentStatus: "running" })
    .where(eq(tables.lessons.id, lessonId));

  await releaseStaleLessonClaims({ lessonId, staleRunId });
}

describe(releaseStaleLessonClaims, () => {
  it("frees only the claims the stopped run holds", async () => {
    const [stale, other] = [randomUUID(), randomUUID()];

    const [held, takenOver] = await Promise.all([
      libraryLessonFixture({
        contentRunId: stale,
        contentStatus: "running",
        specRunId: stale,
        specStatus: "running",
      }),
      libraryLessonFixture({ contentRunId: other, contentStatus: "running" }),
    ]);

    await expect(releaseStaleLessonClaims({ lessonId: held.id, staleRunId: stale })).resolves.toBe(
      true,
    );

    await expect(
      releaseStaleLessonClaims({ lessonId: takenOver.id, staleRunId: stale }),
    ).resolves.toBe(false);

    const states = await getLessonGenerationStates([held.id, takenOver.id]);

    expect(states.get(held.id)).toStrictEqual({
      heldBackDrafts: 0,
      setAside: false,
      status: "failed",
    });

    expect(states.get(takenOver.id)).toStrictEqual({ runId: other, status: "generating" });

    await expect(
      db.query.lessons.findFirst({ where: { id: held.id } }).then(foundRow),
    ).resolves.toMatchObject({ specStatus: "failed" });
  });
});

describe(requestLessonGeneration, () => {
  it("needs a session and hides another learner's private lesson", async () => {
    const owner = await userFixture();
    const lesson = await libraryLessonFixture({ ownerId: owner.id, visibility: "private" });

    mockSession(null);

    await expect(requestLessonGeneration({ lessonId: lesson.id })).resolves.toStrictEqual({
      status: "unauthorized",
    });

    await signInLearner();

    await expect(requestLessonGeneration({ lessonId: lesson.id })).resolves.toStrictEqual({
      status: "notFound",
    });
  });

  it("answers ready, or the run already writing the lesson so a second request follows it", async () => {
    const runId = randomUUID();

    const [written, writing, user] = await Promise.all([
      libraryLessonFixture({ contentStatus: "completed" }),
      libraryLessonFixture({ contentRunId: runId, contentStatus: "running" }),
      userFixture(),
    ]);

    mockSession(user.id);

    await expect(requestLessonGeneration({ lessonId: written.id })).resolves.toStrictEqual({
      status: "ready",
    });

    await expect(requestLessonGeneration({ lessonId: writing.id })).resolves.toStrictEqual({
      generationId: runId,
      status: "generating",
    });
  });

  it("drafts a held-back lesson again, but never one set aside after its last draft, and charges no lesson start", async () => {
    const [heldBack, setAside, user] = await Promise.all([
      libraryLessonFixture({ contentStatus: "failed", heldBackDrafts: [heldBackDraftFixture()] }),
      libraryLessonFixture({
        contentStatus: "failed",
        heldBackDrafts: [heldBackDraftFixture(), heldBackDraftFixture(), heldBackDraftFixture()],
        setAsideAt: new Date(),
      }),
      userFixture(),
    ]);

    mockSession(user.id);

    await expect(requestLessonGeneration({ lessonId: setAside.id })).resolves.toStrictEqual({
      status: "setAside",
    });

    await expect(
      db.$count(tables.usageRecords, eq(tables.usageRecords.userId, user.id)),
    ).resolves.toBe(0);

    await expect(requestLessonGeneration({ lessonId: heldBack.id })).resolves.toMatchObject({
      lessonId: heldBack.id,
      status: "start",
    });
  });

  it("counts a planned lesson as the lesson start it leads to, for the learner's active goal and client", async () => {
    const { goal, plan, user } = await learnerWithPlan();
    const lesson = await libraryLessonFixture();

    await planItemFixture({ lessonId: lesson.id, planId: plan.id });
    mockSession(user.id);

    vi.mocked(headers).mockResolvedValue(
      new Headers({ "user-agent": "Zoonk/42 CFNetwork/3826.500.111 Darwin/25.0.0" }),
    );

    await expect(requestLessonGeneration({ lessonId: lesson.id })).resolves.toStrictEqual({
      analytics: { distinctId: user.id, goalId: goal.id, platform: "ios" },
      forExam: false,
      lessonId: lesson.id,
      status: "start",
    });

    await requestLessonGeneration({ lessonId: lesson.id });

    await expect(
      db.query.usageRecords.findMany({
        columns: { generated: true, kind: true, targetId: true },
        where: { userId: user.id },
      }),
    ).resolves.toStrictEqual([{ generated: true, kind: "lessonStart", targetId: lesson.id }]);
  });

  it("charges only one writer while a shared lesson is waiting to start", async () => {
    const [lesson, first, second] = await Promise.all([
      libraryLessonFixture(),
      userFixture(),
      userFixture(),
    ]);

    const requests = await Promise.all(
      [first, second].map(({ id }) =>
        requestLessonGenerationFor({ lessonId: lesson.id, userId: id }),
      ),
    );

    expect(requests.map((request) => request.status)).toStrictEqual(["start", "start"]);

    await expect(
      db.$count(
        tables.usageRecords,
        matching.usageRecords({ generated: true, kind: "lessonStart", targetId: lesson.id }),
      ),
    ).resolves.toBe(1);
  });

  it("asks each learner for their own admission once a shared lesson's run fails", async () => {
    freezeClock();

    const [lesson, writer, capped, joining] = await Promise.all([
      libraryLessonFixture(),
      userFixture(),
      userFixture(),
      userFixture(),
    ]);

    await Promise.all(
      [writer, capped].map(({ id }, index) =>
        usageRecordsFixture({ count: 19 + index, createdAt: new Date(), userId: id }),
      ),
    );

    const ask = (userId: string) => {
      mockSession(userId);
      return requestLessonGeneration({ lessonId: lesson.id });
    };

    await expect(ask(writer.id)).resolves.toMatchObject({ status: "start" });
    await expect(ask(capped.id)).resolves.toMatchObject({ status: "start" });

    await failWriting(lesson.id);

    await expect(ask(capped.id)).resolves.toMatchObject({
      decision: { limit: { resource: "lessonStart" }, status: "limitReached" },
      status: "refused",
    });

    await expect(ask(writer.id)).resolves.toMatchObject({ status: "start" });
    await expect(ask(capped.id)).resolves.toMatchObject({ status: "start" });
    await expect(ask(joining.id)).resolves.toMatchObject({ status: "start" });

    const spent = await db.query.usageRecords.findMany({
      columns: { releasedAt: true, userId: true },
      orderBy: { id: "asc" },
      where: { costMicros: { gt: 0 }, userId: { in: [writer.id, capped.id, joining.id] } },
    });

    expect(spent).toStrictEqual([
      { releasedAt: expect.any(Date), userId: writer.id },
      { releasedAt: null, userId: writer.id },
    ]);
  });

  it.each(["free", "guest"] as const)(
    "bounds retries of a failing lesson by the day's spend, for %s",
    async (tier) => {
      freezeClock();

      const [lesson, user] = await Promise.all([
        libraryLessonFixture(),
        signInLearner({ guest: tier === "guest" }),
      ]);

      const budget = getDailySpendBudgetMicros(tier);
      const cost = getEstimatedCostMicros({ generated: true, kind: "lessonStart" });

      await usageRecordsFixture({
        costMicros: budget - 2 * cost,
        count: 1,
        createdAt: new Date(),
        kind: "outline",
        userId: user.id,
      });

      await expect(requestLessonGeneration({ lessonId: lesson.id })).resolves.toMatchObject({
        status: "start",
      });

      await failWriting(lesson.id);

      await expect(requestLessonGeneration({ lessonId: lesson.id })).resolves.toMatchObject({
        status: "start",
      });

      await failWriting(lesson.id);

      await expect(requestLessonGeneration({ lessonId: lesson.id })).resolves.toMatchObject({
        decision: { limit: { period: "day", resource: "aiSpend" }, status: "limitReached" },
        status: "refused",
      });
    },
  );

  it("spends again without a second start when a played lesson has to be written again", async () => {
    freezeClock();

    const [lesson, played, joining] = await Promise.all([
      libraryLessonFixture(),
      userFixture(),
      userFixture(),
    ]);

    mockSession(played.id);
    await requestLessonGeneration({ lessonId: lesson.id });

    await learningEventFixture({
      contentIds: { lessonId: lesson.id },
      lessonKind: "library",
      userId: played.id,
    });

    await failWriting(lesson.id);

    await expect(requestLessonGeneration({ lessonId: lesson.id })).resolves.toMatchObject({
      status: "start",
    });

    mockSession(joining.id);

    await expect(requestLessonGeneration({ lessonId: lesson.id })).resolves.toMatchObject({
      status: "start",
    });

    const cost = getEstimatedCostMicros({ generated: true, kind: "lessonStart" });

    await expect(
      db.query.usageRecords.findMany({
        columns: { costMicros: true, generated: true, releasedAt: true, userId: true },
        orderBy: { id: "asc" },
        where: { userId: { in: [played.id, joining.id] } },
      }),
    ).resolves.toStrictEqual([
      { costMicros: cost, generated: true, releasedAt: null, userId: played.id },
      { costMicros: cost, generated: true, releasedAt: expect.any(Date), userId: played.id },
    ]);
  });

  it("refuses a guest who used their one new lesson a rewrite of another they played", async () => {
    const [lesson, guest] = await Promise.all([
      libraryLessonFixture({ contentStatus: "failed" }),
      signInLearner({ guest: true }),
    ]);

    await Promise.all([
      usageRecordsFixture({ count: 1, generated: true, userId: guest.id }),
      db
        .insert(tables.usageRecords)
        .values({
          countedAt: new Date(),
          kind: "lessonStart",
          targetId: lesson.id,
          userId: guest.id,
        }),
    ]);

    await expect(requestLessonGeneration({ lessonId: lesson.id })).resolves.toMatchObject({
      decision: { limit: { resource: "generatedLessons", tier: "guest" }, status: "limitReached" },
      status: "refused",
    });
  });

  it("counts a guest joining another writer only on play and leaves their own written lesson available", async () => {
    const [{ lesson }, writer, guest, next] = await Promise.all([
      playableLessonFixture({ lesson: { contentStatus: "pending" } }),
      userFixture(),
      userFixture(),
      libraryLessonFixture(),
    ]);

    await db.update(tables.users).set({ isAnonymous: true }).where(eq(tables.users.id, guest.id));
    const lessonId = lesson.id;
    mockSession(writer.id);

    await expect(requestLessonGeneration({ lessonId })).resolves.toMatchObject({ status: "start" });

    mockGuestSession(guest.id);

    await expect(requestLessonGeneration({ lessonId })).resolves.toMatchObject({ status: "start" });

    const where = { targetId: lessonId, userId: guest.id } satisfies Filter<"usageRecords">;

    await expect(db.$count(tables.usageRecords, matching.usageRecords(where))).resolves.toBe(0);

    await db
      .update(tables.lessons)
      .set({ contentStatus: "completed" })
      .where(eq(tables.lessons.id, lessonId));

    await expect(
      startLibraryLesson({ input: { timeZone: "UTC" }, lessonId }),
    ).resolves.toMatchObject({ status: "started" });

    await expect(db.query.usageRecords.findFirst({ where }).then(foundRow)).resolves.toMatchObject({
      costMicros: 0,
      countedAt: expect.any(Date),
      generated: false,
    });

    await expect(requestLessonGeneration({ lessonId: next.id })).resolves.toMatchObject({
      status: "start",
    });
  });

  it("restores a guest's written lesson after the last draft fails, keeping the cost and any actual play", async () => {
    const [guest, played, next] = await Promise.all([
      userFixture(),
      userFixture(),
      libraryLessonFixture(),
    ]);

    const lesson = await libraryLessonFixture({ ownerId: guest.id });
    await db.update(tables.users).set({ isAnonymous: true }).where(eq(tables.users.id, guest.id));
    mockGuestSession(guest.id);

    await expect(requestLessonGeneration({ lessonId: lesson.id })).resolves.toMatchObject({
      status: "start",
    });

    const workflowRunId = randomUUID();

    await Promise.all([
      db
        .update(tables.lessons)
        .set({ contentRunId: workflowRunId, contentStatus: "running" })
        .where(eq(tables.lessons.id, lesson.id)),
      db
        .insert(tables.usageRecords)
        .values({
          countedAt: new Date(),
          kind: "lessonStart",
          targetId: lesson.id,
          userId: played.id,
        }),
      learningEventFixture({
        contentIds: { lessonId: lesson.id },
        lessonKind: "library",
        userId: played.id,
      }),
    ]);

    await expect(
      holdBackLessonDraft({
        lessonId: lesson.id,
        model: "test/fixture",
        problems: [],
        workflowRunId,
      }),
    ).resolves.toStrictEqual({ setAside: true });

    const allowance = await getAllowance();

    expect(allowance?.generatedLessons?.used).toBe(0);

    await expect(
      db.query.usageRecords.findFirst({ where: { userId: guest.id } }).then(foundRow),
    ).resolves.toMatchObject({
      costMicros: 200_000,
      guestSpendMicros: 200_000,
      releasedAt: expect.any(Date),
    });

    await expect(
      db.query.usageRecords.findFirst({ where: { userId: played.id } }).then(foundRow),
    ).resolves.toMatchObject({ releasedAt: null, targetId: lesson.id });

    await expect(requestLessonGeneration({ lessonId: next.id })).resolves.toMatchObject({
      status: "start",
    });
  });

  it("refuses an account past this month's new lessons, planned ones included", async () => {
    freezeClock();

    const { plan, user } = await learnerWithPlan();
    const lesson = await libraryLessonFixture();

    await Promise.all([
      planItemFixture({ lessonId: lesson.id, planId: plan.id }),
      usageRecordsFixture({ count: 20, createdAt: new Date(), userId: user.id }),
    ]);

    mockSession(user.id);

    await expect(requestLessonGeneration({ lessonId: lesson.id })).resolves.toMatchObject({
      decision: {
        limit: { period: "rolling30Days", resource: "lessonStart", tier: "free" },
        status: "limitReached",
      },
      status: "refused",
    });
  });

  it("counts every lesson a guest asks for, their plan's included, so one goal can't write its whole plan", async () => {
    const { plan, user: guest } = await learnerWithPlan();
    const [first, second] = await Promise.all([libraryLessonFixture(), libraryLessonFixture()]);

    await Promise.all([
      db.update(tables.users).set({ isAnonymous: true }).where(eq(tables.users.id, guest.id)),
      planItemFixture({ lessonId: first.id, planId: plan.id, position: 0 }),
      planItemFixture({ lessonId: second.id, planId: plan.id, position: 1 }),
    ]);

    mockGuestSession(guest.id);

    await expect(requestLessonGeneration({ lessonId: first.id })).resolves.toMatchObject({
      status: "start",
    });

    await expect(requestLessonGeneration({ lessonId: second.id })).resolves.toMatchObject({
      decision: { limit: { resource: "generatedLessons", tier: "guest" }, status: "limitReached" },
      status: "refused",
    });

    await expect(
      db.query.usageRecords.findMany({
        columns: { generated: true, targetId: true },
        where: { userId: guest.id },
      }),
    ).resolves.toStrictEqual([{ generated: true, targetId: first.id }]);
  });

  it("still moves a guest's one new lesson after a failed attempt was prepared again", async () => {
    const guest = await signInLearner({ guest: true });
    const [failed, next] = await Promise.all([libraryLessonFixture(), libraryLessonFixture()]);

    const request = (lessonId: string) =>
      requestLessonGenerationFor({ lessonId, userId: guest.id });

    await request(failed.id);
    await failWriting(failed.id);

    await expect(request(failed.id)).resolves.toMatchObject({ status: "start" });
    await expect(request(next.id)).resolves.toMatchObject({ status: "start" });
  });

  it("moves a guest's one new lesson once to the lesson their path starts with instead", async () => {
    const guest = await userFixture();

    const [moved, next, again] = await Promise.all([
      libraryLessonFixture(),
      libraryLessonFixture(),
      libraryLessonFixture(),
      db
        .update(tables.users)
        .set({ isAnonymous: true })
        .where(eq(tables.users.id, guest.id))
        .returning()
        .then(foundRow),
    ]);

    const request = (lessonId: string) =>
      requestLessonGenerationFor({ lessonId, userId: guest.id });

    await expect(request(moved.id)).resolves.toMatchObject({ status: "start" });
    await expect(request(next.id)).resolves.toMatchObject({ status: "start" });

    await expect(request(again.id)).resolves.toMatchObject({
      decision: { limit: { resource: "generatedLessons", tier: "guest" }, status: "limitReached" },
      status: "refused",
    });

    await expect(
      db.query.usageRecords.findMany({
        columns: { targetId: true },
        where: { generated: true, releasedAt: { isNull: true }, userId: guest.id },
      }),
    ).resolves.toStrictEqual([{ targetId: next.id }]);
  });
});

describe(getLessonWaitingState, () => {
  it("offers the plan's next written lesson instead of a dead end", async () => {
    const { plan, user } = await learnerWithPlan();
    const runId = randomUUID();

    const [waiting, next] = await Promise.all([
      libraryLessonFixture({ contentRunId: runId, contentStatus: "running" }),
      libraryLessonFixture({ contentStatus: "completed", title: "Ready one" }),
    ]);

    await planItemFixture({ lessonId: waiting.id, planId: plan.id, position: 0 });
    await planItemFixture({ lessonId: next.id, planId: plan.id, position: 1 });
    mockSession(user.id);

    await expect(
      getLessonWaitingState({
        lessonId: waiting.id,
        observeWriter: async () => ({ runId, status: "alive" }),
      }),
    ).resolves.toStrictEqual({
      state: {
        alternative: { kind: "lesson", lessonId: next.id, title: "Ready one" },
        generationId: runId,
        setAside: false,
        status: "generating",
      },
      status: "ready",
    });
  });

  it("offers due reviews when no other lesson is written, and nothing once the lesson is ready", async () => {
    const { user } = await learnerWithPlan();

    const [waiting, ready, skill] = await Promise.all([
      libraryLessonFixture(),
      libraryLessonFixture({ contentStatus: "completed" }),
      skillFixture(),
    ]);

    await learnerSkillFixture({
      due: new Date(Date.now() - 60_000),
      skillId: skill.id,
      userId: user.id,
    });

    mockSession(user.id);

    await expect(getLessonWaitingState({ lessonId: waiting.id })).resolves.toMatchObject({
      state: {
        alternative: { dueSkills: 1, kind: "review" },
        generationId: null,
        status: "notStarted",
      },
    });

    await expect(getLessonWaitingState({ lessonId: ready.id })).resolves.toStrictEqual({
      state: { alternative: null, generationId: null, setAside: false, status: "ready" },
      status: "ready",
    });
  });

  it("says a failed lesson its checks set aside apart from one that can be written again", async () => {
    const { user } = await learnerWithPlan();

    const [setAside, retryable] = await Promise.all([
      libraryLessonFixture({
        contentStatus: "failed",
        heldBackDrafts: [heldBackDraftFixture(), heldBackDraftFixture(), heldBackDraftFixture()],
        setAsideAt: new Date(),
      }),
      libraryLessonFixture({ contentStatus: "failed" }),
    ]);

    mockSession(user.id);

    await expect(getLessonWaitingState({ lessonId: setAside.id })).resolves.toMatchObject({
      state: { setAside: true, status: "failed" },
    });

    await expect(getLessonWaitingState({ lessonId: retryable.id })).resolves.toMatchObject({
      state: { setAside: false, status: "failed" },
    });
  });
});
