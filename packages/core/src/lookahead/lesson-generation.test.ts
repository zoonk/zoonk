import { randomUUID } from "node:crypto";
import { prisma } from "@zoonk/db";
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
import { warmUpFixture } from "@zoonk/testing/fixtures/warm-ups";
import { headers } from "next/headers";
import { describe, expect, it, vi } from "vitest";
import { freezeClock } from "../_test-utils/frozen-clock";
import { mockGuestSession, mockSession } from "../_test-utils/mock-session";
import { getAllowance } from "../entitlements/get-allowance";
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
      prisma.lesson.findUniqueOrThrow({ where: { id: held.id } }),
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

    const stranger = await userFixture();
    mockSession(stranger.id);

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

    await expect(prisma.usageRecord.count({ where: { userId: user.id } })).resolves.toBe(0);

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
      prisma.usageRecord.findMany({
        select: { generated: true, kind: true, targetId: true },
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
      prisma.usageRecord.count({
        where: { generated: true, kind: "lessonStart", targetId: lesson.id },
      }),
    ).resolves.toBe(1);
  });

  it("counts a guest joining another writer only on play and leaves their own written lesson available", async () => {
    const [{ lesson }, writer, guest, next] = await Promise.all([
      playableLessonFixture({ lesson: { contentStatus: "pending" } }),
      userFixture(),
      userFixture(),
      libraryLessonFixture(),
    ]);

    await prisma.user.update({ data: { isAnonymous: true }, where: { id: guest.id } });
    const lessonId = lesson.id;
    mockSession(writer.id);

    await expect(requestLessonGeneration({ lessonId })).resolves.toMatchObject({ status: "start" });

    mockGuestSession(guest.id);

    await expect(requestLessonGeneration({ lessonId })).resolves.toMatchObject({ status: "start" });

    const where = { targetId: lessonId, userId: guest.id };

    await expect(prisma.usageRecord.count({ where })).resolves.toBe(0);

    await prisma.lesson.update({ data: { contentStatus: "completed" }, where: { id: lessonId } });

    await expect(
      startLibraryLesson({ input: { timeZone: "UTC" }, lessonId }),
    ).resolves.toMatchObject({ status: "started" });

    await expect(prisma.usageRecord.findFirstOrThrow({ where })).resolves.toMatchObject({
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
    await prisma.user.update({ data: { isAnonymous: true }, where: { id: guest.id } });
    mockGuestSession(guest.id);

    await expect(requestLessonGeneration({ lessonId: lesson.id })).resolves.toMatchObject({
      status: "start",
    });

    const workflowRunId = randomUUID();

    await Promise.all([
      prisma.lesson.update({
        data: { contentRunId: workflowRunId, contentStatus: "running" },
        where: { id: lesson.id },
      }),
      prisma.usageRecord.create({
        data: {
          countedAt: new Date(),
          kind: "lessonStart",
          targetId: lesson.id,
          userId: played.id,
        },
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
      prisma.usageRecord.findFirstOrThrow({ where: { userId: guest.id } }),
    ).resolves.toMatchObject({
      costMicros: 200_000,
      guestSpendMicros: 200_000,
      releasedAt: expect.any(Date),
    });

    await expect(
      prisma.usageRecord.findFirstOrThrow({ where: { userId: played.id } }),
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
      prisma.user.update({ data: { isAnonymous: true }, where: { id: guest.id } }),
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
      prisma.usageRecord.findMany({
        select: { generated: true, targetId: true },
        where: { userId: guest.id },
      }),
    ).resolves.toStrictEqual([{ generated: true, targetId: first.id }]);
  });

  it("counts a lesson outside the plan as the lesson start it leads to, and refuses a guest past their one", async () => {
    const [lesson, guest] = await Promise.all([libraryLessonFixture(), userFixture()]);

    await prisma.user.update({ data: { isAnonymous: true }, where: { id: guest.id } });
    await usageRecordsFixture({ count: 1, generated: true, userId: guest.id });
    mockGuestSession(guest.id);

    const result = await requestLessonGeneration({ lessonId: lesson.id });

    expect(result).toMatchObject({ decision: { status: "limitReached" }, status: "refused" });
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
        kind: "lesson",
        setAside: false,
        status: "generating",
        warmUpId: null,
      },
      status: "ready",
    });
  });

  it("names the goal's ready warm-up deck only while the goal's first lesson is waited for", async () => {
    const { goal, plan, user } = await learnerWithPlan();

    const [deck, first, finished] = await Promise.all([
      warmUpFixture({ status: "writing" }),
      libraryLessonFixture({ contentRunId: randomUUID(), contentStatus: "running" }),
      libraryLessonFixture({ contentStatus: "completed" }),
    ]);

    await Promise.all([
      prisma.goal.update({ data: { warmUpId: deck.id }, where: { id: goal.id } }),
      planItemFixture({ lessonId: first.id, planId: plan.id, position: 0 }),
      planItemFixture({ lessonId: finished.id, planId: plan.id, position: 1 }),
    ]);

    mockSession(user.id);

    await expect(getLessonWaitingState({ lessonId: first.id })).resolves.toMatchObject({
      state: { status: "generating", warmUpId: null },
    });

    await prisma.warmUp.update({ data: { status: "ready" }, where: { id: deck.id } });

    await expect(getLessonWaitingState({ lessonId: first.id })).resolves.toMatchObject({
      state: { status: "generating", warmUpId: deck.id },
    });

    await learningEventFixture({
      contentIds: { lessonId: finished.id },
      goalId: goal.id,
      lessonKind: "library",
      userId: user.id,
    });

    await expect(getLessonWaitingState({ lessonId: first.id })).resolves.toMatchObject({
      state: { status: "generating", warmUpId: null },
    });

    await prisma.lesson.delete({ where: { id: finished.id } });

    await expect(getLessonWaitingState({ lessonId: first.id })).resolves.toMatchObject({
      state: { status: "generating", warmUpId: null },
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
        kind: "lesson",
        status: "notStarted",
      },
    });

    await expect(getLessonWaitingState({ lessonId: ready.id })).resolves.toStrictEqual({
      state: {
        alternative: null,
        generationId: null,
        kind: "lesson",
        setAside: false,
        status: "ready",
        warmUpId: null,
      },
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
