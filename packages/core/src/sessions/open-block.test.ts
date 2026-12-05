import { type StudySessionBlock, prisma } from "@zoonk/db";
import { planItemFixture } from "@zoonk/testing/fixtures/goals";
import { learningProfileFixture } from "@zoonk/testing/fixtures/learning-profiles";
import { libraryChapterFixture } from "@zoonk/testing/fixtures/library-chapters";
import { libraryLessonFixture } from "@zoonk/testing/fixtures/library-lessons";
import {
  studySessionBlockFixture,
  studySessionFixture,
} from "@zoonk/testing/fixtures/study-sessions";
import { userFixture } from "@zoonk/testing/fixtures/users";
import { toUTCMidnight } from "@zoonk/utils/date";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import {
  LEARNER_LOCK,
  holdLearnerLock,
  waitForBlockedStatement,
} from "../_test-utils/learner-lock";
import { mockSession } from "../_test-utils/mock-session";
import { toProduceBlock } from "../exams/essays/produce-block";
import { endLessonsAsk } from "../lookahead/lessons-ask";
import { SESSION_NOW, SESSION_TODAY, sessionGoalFixture } from "./_test-utils/session-goal";
import { loadDayStandInCourseIds } from "./_utils/outlining-stand-ins";
import { claimStudySessionSummaryVisit } from "./claim-study-session-summary-visit";
import { toDayBlockRef } from "./day-block";
import { getStudySession } from "./get-study-session";
import { openStudyBlock } from "./open-block";
import { openStudyDay } from "./open-study-day";

const BOSS = {
  kind: "boss",
  mock: false,
  passMark: 0,
  phase: 0,
  rematch: false,
  timeLimitMinutes: null,
} as const;

function owedPreparations(sessionId: string) {
  return prisma.followUp.count({ where: { key: sessionId, kind: "prepareSession" } });
}

function readBlock(block: Pick<StudySessionBlock, "id">) {
  return prisma.studySessionBlock.findUniqueOrThrow({ where: { id: block.id } });
}

async function learnerSession() {
  const user = await userFixture();
  const session = await studySessionFixture({ userId: user.id });
  mockSession(user.id);
  return { session, user };
}

async function goalDaySession() {
  const user = await userFixture();
  const { goal, plan } = await sessionGoalFixture({ userId: user.id });
  const session = await studySessionFixture({ goalId: goal.id, userId: user.id });
  mockSession(user.id);
  return { plan, session };
}

function tap(block: Pick<StudySessionBlock, "id">) {
  return openStudyBlock({ target: { blockId: block.id, kind: "block" }, timeZone: "UTC" });
}

function mission(block: Pick<StudySessionBlock, "id">) {
  return openStudyBlock({ target: { blockId: block.id, kind: "mission" }, timeZone: "UTC" });
}

describe("the learner opens a study block", () => {
  beforeEach(() => {
    vi.useFakeTimers({ toFake: ["Date"] });
    vi.setSystemTime(SESSION_NOW);
  });

  afterEach(() => vi.useRealTimers());

  it("opens the tapped review by its position when an older client drops the map flag", async () => {
    const [{ plan, session }, chapter] = await Promise.all([
      goalDaySession(),
      libraryChapterFixture(),
    ]);

    const item = await planItemFixture({ kind: "review", planId: plan.id });
    const refPayload = { planItemId: item.id, planItemKey: "review:exam-eve" };

    const [map, review] = await Promise.all([
      studySessionBlockFixture({
        kind: "review",
        payload: { ...refPayload, maps: [{ chapterId: chapter.id, lessonId: null }] },
        position: 0,
        sessionId: session.id,
      }),
      studySessionBlockFixture({
        kind: "review",
        payload: refPayload,
        position: 1,
        sessionId: session.id,
      }),
    ]);

    const input = { goalId: session.goalId!, shownDate: "2026-09-30", timeZone: "UTC" };

    const seen = await getStudySession({
      input: { timeZone: input.timeZone },
      sessionId: session.id,
    });

    if (seen.status !== "ready") {
      throw new Error("Expected the saved review rows");
    }

    const mapRow = seen.session.blocks.find((block) => block.id === map.id)!;
    const mapRef = toDayBlockRef(mapRow);

    const {
      flags: { mapReview, ...flags },
      ...ref
    } = mapRef;

    expect(mapReview).toBe(true);

    const legacyRef = { ...ref, flags };
    const reviewRow = seen.session.blocks.find((block) => block.id === review.id)!;

    expect(toDayBlockRef(reviewRow)).toStrictEqual({ ...legacyRef, position: review.position });

    await expect(
      openStudyDay({ ...input, target: { kind: "ref", ref: legacyRef } }),
    ).resolves.toMatchObject({
      opening: { blockId: map.id, kind: "session", sessionId: session.id },
      targetStatus: "resolved",
    });

    await expect(
      openStudyDay({ ...input, target: { kind: "ref", ref: toDayBlockRef(reviewRow) } }),
    ).resolves.toMatchObject({
      opening: { blockId: review.id, kind: "session", sessionId: session.id },
      targetStatus: "resolved",
    });

    await expect(
      openStudyDay({ ...input, showsMapReview: true, target: { kind: "ref", ref: mapRef } }),
    ).resolves.toMatchObject({
      opening: { blockId: map.id, kind: "session", sessionId: session.id },
      targetStatus: "resolved",
    });
  });

  it("starts a written lesson in the player and prepares what comes next", async () => {
    const [{ session }, lesson] = await Promise.all([
      learnerSession(),
      libraryLessonFixture({ contentStatus: "completed" }),
    ]);

    const block = await studySessionBlockFixture({ lessonId: lesson.id, sessionId: session.id });

    await expect(tap(block)).resolves.toStrictEqual({
      opening: { blockId: block.id, kind: "lesson", lessonId: lesson.id, sessionId: session.id },
      status: "ready",
    });

    await expect(readBlock(block)).resolves.toMatchObject({ status: "active" });
    await expect(owedPreparations(session.id)).resolves.toBe(1);
  });

  it("leaves an unwritten lesson to the learner's request, with nothing started or prepared", async () => {
    const [{ session }, lesson] = await Promise.all([
      learnerSession(),
      libraryLessonFixture({ contentStatus: "pending" }),
    ]);

    const block = await studySessionBlockFixture({ lessonId: lesson.id, sessionId: session.id });

    await expect(tap(block)).resolves.toStrictEqual({
      opening: {
        blockId: block.id,
        kind: "unwrittenLesson",
        lessonId: lesson.id,
        sessionId: session.id,
      },
      status: "ready",
    });

    await expect(readBlock(block)).resolves.toMatchObject({ status: "pending" });
    await expect(owedPreparations(session.id)).resolves.toBe(0);
  });

  it("returns to Today without preparing a deleted lesson in a session without a goal", async () => {
    const { session } = await learnerSession();
    const block = await studySessionBlockFixture({ lessonId: null, sessionId: session.id });

    await expect(tap(block)).resolves.toStrictEqual({
      opening: { kind: "today" },
      status: "ready",
    });

    await expect(readBlock(block)).resolves.toMatchObject({ status: "pending" });
    await expect(owedPreparations(session.id)).resolves.toBe(0);
  });

  it("returns to Today and records a preparation ask for a saved block whose lesson was deleted", async () => {
    const [{ plan, session }, lesson] = await Promise.all([
      goalDaySession(),
      libraryLessonFixture(),
    ]);

    const block = await studySessionBlockFixture({ lessonId: lesson.id, sessionId: session.id });
    await prisma.lesson.delete({ where: { id: lesson.id } });

    const goal = await prisma.goal.findUniqueOrThrow({ where: { id: plan.goalId } });

    await expect(
      loadDayStandInCourseIds({ goal, localDate: session.localDate }),
    ).resolves.toStrictEqual([]);

    const readSession = () =>
      getStudySession({ input: { timeZone: "UTC" }, sessionId: session.id });

    await expect(readSession()).resolves.toMatchObject({ session: { lessonsComing: false } });

    await expect(tap(block)).resolves.toStrictEqual({
      opening: { kind: "today" },
      status: "ready",
    });

    const askedAt = SESSION_NOW.getTime();

    await expect(readBlock(block)).resolves.toMatchObject({ lessonId: null, status: "pending" });

    await expect(prisma.plan.findUnique({ where: { id: plan.id } })).resolves.toMatchObject({
      lessonsAskedAt: SESSION_NOW,
    });

    await expect(
      prisma.followUp.findMany({
        where: { key: goal.id, kind: "prepareGoalLessons", userId: session.userId },
      }),
    ).resolves.toMatchObject([{ input: { goalId: goal.id, lessonsAskedAt: askedAt } }]);

    await expect(readSession()).resolves.toMatchObject({
      session: { blocks: [{ lesson: null }], lessonsComing: true },
    });

    await endLessonsAsk({ askedAt, goalId: goal.id, startedCourseIds: [] });

    await expect(prisma.plan.findUnique({ where: { id: plan.id } })).resolves.toMatchObject({
      lessonsAskedAt: null,
    });

    await expect(readSession()).resolves.toMatchObject({ session: { lessonsComing: false } });
  });

  it("starts review on the session screen and an essay on its own", async () => {
    const { session } = await learnerSession();

    const [review, essay] = await Promise.all([
      studySessionBlockFixture({ kind: "review", position: 0, sessionId: session.id }),
      studySessionBlockFixture({ kind: "produce", position: 1, sessionId: session.id }),
    ]);

    await expect(tap(review)).resolves.toStrictEqual({
      opening: { blockId: review.id, kind: "session", sessionId: session.id },
      status: "ready",
    });

    await expect(tap(essay)).resolves.toStrictEqual({
      opening: { blockId: essay.id, kind: "essay", sessionId: session.id },
      status: "ready",
    });

    await expect(readBlock(review)).resolves.toMatchObject({ startedAt: SESSION_NOW });
    await expect(readBlock(essay)).resolves.toMatchObject({ status: "active" });
  });

  it("opens the session for a finished step and starts unfinished work", async () => {
    const { session, user } = await learnerSession();

    const [done, review] = await Promise.all([
      studySessionBlockFixture({
        completedAt: SESSION_NOW,
        kind: "review",
        position: 0,
        sessionId: session.id,
        status: "completed",
      }),
      studySessionBlockFixture({ kind: "review", position: 1, sessionId: session.id }),
      learningProfileFixture({ userId: user.id }),
      prisma.dailyProgress.create({
        data: {
          date: toUTCMidnight(SESSION_NOW),
          dayOfWeek: 0,
          timeSpentSeconds: 900,
          userId: user.id,
        },
      }),
    ]);

    await expect(tap(done)).resolves.toStrictEqual({
      opening: { blockId: null, kind: "session", sessionId: session.id },
      status: "ready",
    });

    await expect(tap(review)).resolves.toStrictEqual({
      opening: { blockId: review.id, kind: "session", sessionId: session.id },
      status: "ready",
    });

    await expect(readBlock(review)).resolves.toMatchObject({ status: "active" });
  });

  it("opens the next available block when an extra writing block returns tomorrow", async () => {
    const { session, user } = await learnerSession();

    const produce = toProduceBlock({
      minutes: 8,
      taskKey: "policy",
      title: "Policy",
      unit: "drill",
    });

    const [, review] = await Promise.all([
      studySessionBlockFixture({
        ...produce,
        payload: { ...produce.payload, extra: true },
        position: 0,
        sessionId: session.id,
      }),
      studySessionBlockFixture({ kind: "review", position: 1, sessionId: session.id }),
      prisma.writingAdmission.createMany({
        data: Array.from({ length: 6 }, () => ({
          extra: true,
          id: crypto.randomUUID(),
          itemIds: [],
          localDate: SESSION_TODAY,
          userId: user.id,
        })),
      }),
    ]);

    await expect(
      openStudyBlock({ target: { kind: "next", sessionId: session.id }, timeZone: "UTC" }),
    ).resolves.toMatchObject({ opening: { blockId: review.id, kind: "session" }, status: "ready" });
  });

  it("continues directly to Today after a seen summary unless a reward is waiting", async () => {
    const { session, user } = await learnerSession();
    await studySessionBlockFixture({ sessionId: session.id, status: "completed" });

    const next = () =>
      openStudyBlock({ target: { kind: "next", sessionId: session.id }, timeZone: "UTC" });

    const summary = {
      opening: { blockId: null, kind: "session", sessionId: session.id },
      status: "ready",
    };

    await expect(next()).resolves.toStrictEqual(summary);

    await claimStudySessionSummaryVisit({
      input: { visitId: crypto.randomUUID() },
      sessionId: session.id,
    });

    await expect(next()).resolves.toStrictEqual({ opening: { kind: "today" }, status: "ready" });

    await prisma.milestone.create({ data: { key: "yellow", kind: "belt", userId: user.id } });

    await expect(next()).resolves.toStrictEqual(summary);
  });

  it("opens a challenge on its own screen without starting it, and prepares the session", async () => {
    const { session } = await learnerSession();

    const [boss, mock] = await Promise.all([
      studySessionBlockFixture({
        kind: "checkpoint",
        payload: { checkpoint: BOSS, itemIds: [] },
        position: 0,
        sessionId: session.id,
      }),
      studySessionBlockFixture({
        kind: "checkpoint",
        payload: {
          checkpoint: {
            ...BOSS,
            kind: "weekly",
            mock: true,
            mockIdentity: { day: 1, fullLength: false },
          },
          itemIds: [],
        },
        position: 1,
        sessionId: session.id,
      }),
    ]);

    await expect(tap(boss)).resolves.toStrictEqual({
      opening: { blockId: boss.id, kind: "checkpoint", sessionId: session.id },
      status: "ready",
    });

    await expect(tap(mock)).resolves.toStrictEqual({
      opening: { blockId: mock.id, kind: "mock", sessionId: session.id },
      status: "ready",
    });

    await expect(readBlock(boss)).resolves.toMatchObject({ status: "pending" });
    await expect(owedPreparations(session.id)).resolves.toBe(1);
  });

  it("opens a planned challenge that isn't a language call on its intro", async () => {
    const { plan, session } = await goalDaySession();

    const planItem = await planItemFixture({
      kind: "boss",
      phase: 0,
      planId: plan.id,
      position: 9,
    });

    const block = await studySessionBlockFixture({
      kind: "checkpoint",
      payload: { checkpoint: BOSS, itemIds: [], planItemId: planItem.id },
      sessionId: session.id,
    });

    await expect(mission(block)).resolves.toStrictEqual({
      opening: {
        blockId: block.id,
        kind: "challenge",
        planItemId: planItem.id,
        sessionId: session.id,
      },
      status: "ready",
    });
  });

  it("Continue opens the next step, but never a mock the learner didn't see", async () => {
    const { session } = await learnerSession();

    const [review, mock] = await Promise.all([
      studySessionBlockFixture({ kind: "review", position: 0, sessionId: session.id }),
      studySessionBlockFixture({
        kind: "checkpoint",
        payload: {
          checkpoint: {
            ...BOSS,
            kind: "weekly",
            mock: true,
            mockIdentity: { day: 1, fullLength: false },
          },
          itemIds: [],
        },
        position: 1,
        sessionId: session.id,
      }),
    ]);

    await prisma.studySessionBlock.update({
      data: { completedAt: SESSION_NOW, status: "completed" },
      where: { id: review.id },
    });

    await expect(
      openStudyBlock({
        target: { expectedBlockId: review.id, kind: "next", sessionId: session.id },
        timeZone: "UTC",
      }),
    ).resolves.toStrictEqual({ opening: { kind: "changed" }, status: "ready" });

    await expect(
      openStudyBlock({
        target: { expectedBlockId: mock.id, kind: "next", sessionId: session.id },
        timeZone: "UTC",
      }),
    ).resolves.toStrictEqual({
      opening: { blockId: mock.id, kind: "mock", sessionId: session.id },
      status: "ready",
    });

    await expect(readBlock(mock)).resolves.toMatchObject({ status: "pending" });
  });

  it("Continue goes back to Today on a day that's over", async () => {
    const user = await userFixture();

    const session = await studySessionFixture({
      localDate: new Date("2026-09-20T00:00:00Z"),
      userId: user.id,
    });

    await studySessionBlockFixture({ kind: "review", sessionId: session.id });
    mockSession(user.id);

    await expect(
      openStudyBlock({ target: { kind: "next", sessionId: session.id }, timeZone: "UTC" }),
    ).resolves.toStrictEqual({ opening: { kind: "today" }, status: "ready" });
  });

  it("a mission opens only a block still free to start", async () => {
    const { session } = await goalDaySession();

    const [review, done] = await Promise.all([
      studySessionBlockFixture({ kind: "review", position: 0, sessionId: session.id }),
      studySessionBlockFixture({
        completedAt: SESSION_NOW,
        kind: "practice",
        position: 1,
        sessionId: session.id,
        status: "completed",
      }),
    ]);

    await expect(mission(done)).resolves.toStrictEqual({
      opening: { kind: "changed" },
      status: "ready",
    });

    await expect(mission(review)).resolves.toStrictEqual({
      opening: { blockId: review.id, kind: "session", sessionId: session.id },
      status: "ready",
    });
  });

  it("a mission whose block a plan change removed opens nothing", async () => {
    const { session } = await goalDaySession();
    const block = await studySessionBlockFixture({ kind: "review", sessionId: session.id });

    await prisma.studySessionBlock.delete({ where: { id: block.id } });

    await expect(mission(block)).resolves.toStrictEqual({
      opening: { kind: "changed" },
      status: "ready",
    });
  });

  it("a mission whose block a plan change removes while it opens opens nothing", async () => {
    const user = await userFixture();
    const { goal } = await sessionGoalFixture({ userId: user.id });
    const session = await studySessionFixture({ goalId: goal.id, userId: user.id });
    const block = await studySessionBlockFixture({ kind: "review", sessionId: session.id });
    mockSession(user.id);

    const planChange = holdLearnerLock({
      beforeCommit: (tx) => tx.studySessionBlock.delete({ where: { id: block.id } }),
      userId: user.id,
    });

    const pid = await planChange.pid;
    const opened = mission(block);

    try {
      await waitForBlockedStatement(pid, LEARNER_LOCK);
    } finally {
      planChange.release();
      await planChange.done;
    }

    await expect(opened).resolves.toStrictEqual({ opening: { kind: "changed" }, status: "ready" });
  });

  it("a mission reads today in the learner's zone when the goal has none saved", async () => {
    const user = await userFixture();
    const { goal } = await sessionGoalFixture({ goal: { timezone: null }, userId: user.id });

    const session = await studySessionFixture({
      goalId: goal.id,
      localDate: new Date("2026-09-30T00:00:00Z"),
      userId: user.id,
    });

    const block = await studySessionBlockFixture({ kind: "review", sessionId: session.id });
    mockSession(user.id);
    vi.setSystemTime(new Date("2026-10-01T02:00:00Z"));

    await expect(
      openStudyBlock({
        target: { blockId: block.id, kind: "mission" },
        timeZone: "America/New_York",
      }),
    ).resolves.toStrictEqual({
      opening: { blockId: block.id, kind: "session", sessionId: session.id },
      status: "ready",
    });
  });

  it("a mission from a day that's over opens nothing, even a step left unstarted", async () => {
    const user = await userFixture();
    const { goal } = await sessionGoalFixture({ userId: user.id });

    const session = await studySessionFixture({
      goalId: goal.id,
      localDate: new Date("2026-09-20T00:00:00Z"),
      userId: user.id,
    });

    const block = await studySessionBlockFixture({ kind: "review", sessionId: session.id });
    mockSession(user.id);

    await expect(mission(block)).resolves.toStrictEqual({
      opening: { kind: "changed" },
      status: "ready",
    });

    await expect(readBlock(block)).resolves.toMatchObject({ status: "pending" });
  });

  it("a tap from a day that's over goes back to Today for a step left unstarted, and goes on with one under way", async () => {
    const user = await userFixture();
    const { goal } = await sessionGoalFixture({ userId: user.id });

    const session = await studySessionFixture({
      goalId: goal.id,
      localDate: new Date("2026-09-20T00:00:00Z"),
      userId: user.id,
    });

    const [pending, active] = await Promise.all([
      studySessionBlockFixture({ kind: "review", position: 0, sessionId: session.id }),
      studySessionBlockFixture({
        kind: "practice",
        position: 1,
        sessionId: session.id,
        status: "active",
      }),
    ]);

    mockSession(user.id);

    await expect(tap(pending)).resolves.toStrictEqual({
      opening: { kind: "today" },
      status: "ready",
    });

    await expect(readBlock(pending)).resolves.toMatchObject({ status: "pending" });

    await expect(tap(active)).resolves.toStrictEqual({
      opening: { blockId: active.id, kind: "session", sessionId: session.id },
      status: "ready",
    });
  });

  it("opens nothing for a signed-out visitor or another learner's block", async () => {
    const { session } = await learnerSession();
    const block = await studySessionBlockFixture({ kind: "review", sessionId: session.id });
    const stranger = await userFixture();

    mockSession(stranger.id);

    await expect(tap(block)).resolves.toStrictEqual({ status: "notFound" });

    await expect(mission(block)).resolves.toStrictEqual({
      opening: { kind: "changed" },
      status: "ready",
    });

    await expect(
      openStudyBlock({ target: { kind: "next", sessionId: session.id }, timeZone: "UTC" }),
    ).resolves.toStrictEqual({ status: "notFound" });

    mockSession(null);

    await expect(tap(block)).resolves.toStrictEqual({ status: "unauthorized" });
    await expect(mission(block)).resolves.toStrictEqual({ status: "unauthorized" });
    await expect(readBlock(block)).resolves.toMatchObject({ status: "pending" });
  });

  it("opening a day not saved yet opens its next step in the same request", async () => {
    const user = await userFixture();
    const { goal } = await sessionGoalFixture({ userId: user.id });
    await learningProfileFixture({ activeGoalId: goal.id, userId: user.id });
    mockSession(user.id);

    const day = { goalId: goal.id, shownDate: "2026-09-30", timeZone: "UTC" };
    const opened = await openStudyDay({ ...day, target: { kind: "next", shown: null } });

    if (opened.status !== "opened" || !opened.target) {
      throw new Error("Expected the day's next step");
    }

    const { lessonId } = opened.target;

    expect(opened).toMatchObject({
      opening: { blockId: opened.target.id, kind: "unwrittenLesson", lessonId },
      targetStatus: "next",
    });

    await expect(openStudyDay(day)).resolves.toMatchObject({ opening: null, targetStatus: null });
  });
});
