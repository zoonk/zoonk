import { randomUUID } from "node:crypto";
import { prisma } from "@zoonk/db";
import { goalFixture } from "@zoonk/testing/fixtures/goals";
import {
  attemptFixture,
  learnerSkillFixture,
  mistakeFixture,
} from "@zoonk/testing/fixtures/learner";
import { choiceItemContent, itemFixture, skillFixture } from "@zoonk/testing/fixtures/skills";
import {
  studySessionBlockFixture,
  studySessionFixture,
} from "@zoonk/testing/fixtures/study-sessions";
import { userFixture } from "@zoonk/testing/fixtures/users";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { mockSession } from "../_test-utils/mock-session";
import { mistakeShowing, pickInBlock, pickInMistake } from "../_test-utils/shown-choice";
import { getWritingAttemptId } from "../exams/essays/_utils/writing-attempt-id";
import { answerMistakePractice } from "../mistakes/answer-mistake-practice";
import { loadStudyWeek } from "../progress/_utils/load-study-week";
import { SESSION_NOW, SESSION_TODAY, sessionGoalFixture } from "./_test-utils/session-goal";
import {
  captureDaySession,
  lockDaySession,
  restoreDaySession,
} from "./_utils/day-session-snapshot";
import { followPlanChangeToday } from "./_utils/refresh-day-session";
import { settleSessionDay } from "./_utils/settle-session-day";
import { addExtraStudyBlock } from "./add-extra-study-block";
import { answerStudyQuestion } from "./answer-study-question";
import { readBlockPayload } from "./block-payload";
import { toDayBlockRef } from "./day-block";
import { finishStudyBlock } from "./finish-study-block";
import { getSessionPageView } from "./get-session-page-view";
import { getStudyBlockSkipOffer } from "./get-study-block-skip-offer";
import { getStudySession } from "./get-study-session";
import { getStudySessionSummary } from "./get-study-session-summary";
import { openStudyBlock } from "./open-block";
import { setStudyBlockSkipped } from "./set-study-block-skipped";
import { startStudyBlock } from "./start-study-block";

const TIME_ZONE = "UTC";
const SHOWN_DATE = "2026-09-30";

async function learnerDay({ language = false, plannedMinutes = 20 } = {}) {
  const user = await userFixture();

  const goal = await goalFixture({
    dailyMinutes: plannedMinutes,
    kind: language ? "language" : "learn",
    timezone: TIME_ZONE,
    userId: user.id,
  });

  const session = await studySessionFixture({
    goalId: goal.id,
    localDate: SESSION_TODAY,
    plannedMinutes,
    userId: user.id,
  });

  mockSession(user.id);

  return { goal, session, user };
}

function skipInput(blockId: string, skipRevision: string | null = null) {
  return {
    skipRevision,
    skipped: true,
    target: { blockId, kind: "block" as const },
    timeZone: TIME_ZONE,
  };
}

function blockRow(id: string) {
  return prisma.studySessionBlock.findUniqueOrThrow({ where: { id } });
}

function owed(userId: string) {
  return prisma.followUp.findMany({ where: { userId } });
}

async function questionDay() {
  const [day, skill] = await Promise.all([learnerDay(), skillFixture()]);

  const items = await Promise.all(
    Array.from({ length: 2 }, () =>
      itemFixture({ content: choiceItemContent(), skillId: skill.id }),
    ),
  );

  const block = await studySessionBlockFixture({
    estimatedMinutes: 5,
    kind: "review",
    payload: {
      capsules: [
        {
          format: "rapidFire",
          itemIds: items.map(({ id }) => id),
          key: "review",
          lessonId: null,
          skillIds: [skill.id],
          title: "Review",
        },
      ],
    },
    sessionId: day.session.id,
  });

  const input = { timeZone: TIME_ZONE };
  const scope = { blockId: block.id, sessionId: day.session.id };

  return {
    ...day,
    answer: (item = items[0]!) =>
      answerStudyQuestion({
        ...scope,
        input: {
          ...input,
          answer: pickInBlock({ blockId: block.id, item }),
          durationMs: 1000,
          itemId: item.id,
        },
      }),
    block,
    finish: () => finishStudyBlock({ ...scope, input }),
    items,
    start: () => startStudyBlock({ ...scope, input }),
  };
}

describe(setStudyBlockSkipped, () => {
  beforeEach(() => {
    vi.useFakeTimers({ toFake: ["Date"] });
    vi.setSystemTime(SESSION_NOW);
  });

  afterEach(() => vi.useRealTimers());

  it("refuses a skip whose displayed day differs from the saved block's current day", async () => {
    const { block } = await questionDay();
    const skip = skipInput(block.id);

    await expect(
      setStudyBlockSkipped({ ...skip, target: { ...skip.target, shownDate: "2026-09-29" } }),
    ).resolves.toStrictEqual({ status: "changed" });

    await expect(blockRow(block.id)).resolves.toMatchObject({ status: "pending" });

    await expect(
      setStudyBlockSkipped({ ...skip, target: { ...skip.target, shownDate: SHOWN_DATE } }),
    ).resolves.toMatchObject({ status: "applied" });
  });

  it("takes the notebook out of today's time and keeps the review and lessons through settlement and rebuild", async () => {
    const user = await userFixture();

    const { goal, items, lessons, planItems } = await sessionGoalFixture({
      challengesDone: true,
      goal: { dailyMinutes: 20 },
      userId: user.id,
    });

    mockSession(user.id);
    const item = items[0]!;

    const [mastery, session, mistake] = await Promise.all([
      learnerSkillFixture({ due: SESSION_TODAY, skillId: item.skillId, userId: user.id }),
      studySessionFixture({
        goalId: goal.id,
        localDate: SESSION_TODAY,
        plannedMinutes: 20,
        startedAt: SESSION_NOW,
        status: "active",
        userId: user.id,
      }),
      mistakeFixture({ itemId: item.id, skillId: item.skillId, userId: user.id }),
    ]);

    const blocks = await Promise.all([
      studySessionBlockFixture({
        estimatedMinutes: 5,
        kind: "practice",
        payload: { mistakeIds: [mistake.id] },
        position: 0,
        sessionId: session.id,
      }),
      studySessionBlockFixture({
        estimatedMinutes: 5,
        kind: "review",
        payload: { itemIds: [item.id] },
        position: 1,
        sessionId: session.id,
      }),
      ...lessons
        .slice(0, 2)
        .map((lesson, index) =>
          studySessionBlockFixture({
            estimatedMinutes: 5,
            lessonId: lesson.id,
            payload: { planItemId: planItems[index]!.id },
            position: index + 2,
            sessionId: session.id,
          }),
        ),
    ]);

    const [notebook] = blocks;

    const rows = () =>
      prisma.studySessionBlock.findMany({
        orderBy: { position: "asc" },
        where: { sessionId: session.id },
      });

    const rebuild = () =>
      followPlanChangeToday({
        goalId: goal.id,
        localDate: SESSION_TODAY,
        timeZone: TIME_ZONE,
        userId: user.id,
      });

    await rebuild();
    const before = await rows();

    const sessionBefore = await prisma.studySession.findUniqueOrThrow({
      where: { id: session.id },
    });

    await expect(setStudyBlockSkipped(skipInput(notebook!.id))).resolves.toStrictEqual({
      sessionId: session.id,
      status: "applied",
    });

    await settleSessionDay({ sessionId: session.id, timeZone: TIME_ZONE, userId: user.id });

    const immediately = await rows();

    expect(immediately.map(({ id }) => id)).toStrictEqual(before.map(({ id }) => id));

    await rebuild();
    const kept = await rows();

    expect(kept.map(({ id }) => id)).toStrictEqual(before.map(({ id }) => id));
    expect(kept.find(({ id }) => id === notebook?.id)?.status).toBe("skipped");

    const planned = sessionBefore.plannedMinutes - (notebook?.estimatedMinutes ?? 0);

    await expect(
      getSessionPageView({ goalId: goal.id, timeZone: TIME_ZONE }),
    ).resolves.toMatchObject({ session: { minutes: { left: planned, planned } }, status: "ready" });

    await expect(prisma.mistake.findUnique({ where: { id: mistake.id } })).resolves.toMatchObject({
      status: "open",
    });

    await expect(
      prisma.learnerSkill.findUnique({ where: { id: mastery.id } }),
    ).resolves.toMatchObject({ due: mastery.due });
  });

  it.each([
    { kind: "learn", payload: {} },
    { kind: "review", payload: {} },
    { kind: "practice", payload: { extra: true, refresh: true } },
    { kind: "practice", payload: { patternId: randomUUID() } },
    { kind: "produce", payload: {} },
    {
      kind: "checkpoint",
      payload: {
        checkpoint: { kind: "weekly", mock: false, passMark: 1, phase: 0, timeLimitMinutes: null },
      },
    },
  ] as const)("can skip and restore an unstarted $kind block", async ({ kind, payload }) => {
    const { session, user } = await learnerDay();
    const block = await studySessionBlockFixture({ kind, payload, sessionId: session.id });

    await expect(setStudyBlockSkipped(skipInput(block.id))).resolves.toStrictEqual({
      sessionId: session.id,
      status: "applied",
    });

    const skipped = await blockRow(block.id);

    expect(skipped).toMatchObject({
      brainPower: 0,
      completedAt: null,
      startedAt: null,
      status: "skipped",
    });

    expect(readBlockPayload(skipped).skippedAt).toBe(SESSION_NOW.toISOString());
    await expect(owed(user.id)).resolves.toStrictEqual([]);

    await expect(
      setStudyBlockSkipped({
        ...skipInput(block.id, readBlockPayload(skipped).skipRevision),
        skipped: false,
      }),
    ).resolves.toStrictEqual({ sessionId: session.id, status: "applied" });

    expect(readBlockPayload(await blockRow(block.id)).skippedAt).toBeUndefined();
    await expect(blockRow(block.id)).resolves.toMatchObject({ status: "pending" });
  });

  it("offers a weekly call again after putting it back today", async () => {
    const { session, user } = await learnerDay({ language: true });

    await prisma.subscription.create({
      data: { plan: "plus", provider: "zoonk", referenceId: user.id, status: "active" },
    });

    const block = await studySessionBlockFixture({
      estimatedMinutes: 10,
      kind: "checkpoint",
      payload: {
        checkpoint: {
          call: true,
          kind: "weekly",
          mock: false,
          passMark: 1,
          phase: 0,
          timeLimitMinutes: null,
        },
      },
      sessionId: session.id,
    });

    const view = () => getStudySession({ input: {}, sessionId: session.id });

    await expect(getStudyBlockSkipOffer(block.id)).resolves.toMatchObject({
      block: { skip: "offer" },
    });

    await expect(view()).resolves.toMatchObject({
      session: {
        blocks: [{ checkpoint: { call: true }, skip: "offer" }],
        minutes: { planned: 20 },
      },
    });

    await expect(setStudyBlockSkipped(skipInput(block.id))).resolves.toMatchObject({
      status: "applied",
    });

    const { skipRevision } = readBlockPayload(await blockRow(block.id));

    await expect(getStudyBlockSkipOffer(block.id)).resolves.toBeNull();

    await expect(view()).resolves.toMatchObject({
      session: {
        blocks: [{ checkpoint: { call: true }, skip: "putBack", skipRevision }],
        minutes: { planned: 10 },
      },
    });

    await expect(
      setStudyBlockSkipped({ ...skipInput(block.id, skipRevision), skipped: false }),
    ).resolves.toMatchObject({ status: "applied" });

    await expect(getStudyBlockSkipOffer(block.id)).resolves.toMatchObject({
      block: { skip: "offer" },
    });

    await expect(view()).resolves.toMatchObject({
      session: {
        blocks: [{ checkpoint: { call: true }, skip: "offer" }],
        minutes: { planned: 20 },
      },
    });
  });

  it.each([
    { answered: false, kind: "weekly", language: false, mock: true, status: "pending" },
    { answered: true, kind: "boss", language: false, mock: false, status: "active" },
    { answered: false, kind: "boss", language: true, mock: false, status: "active" },
    { answered: false, kind: "weekly", language: true, mock: false, status: "active" },
  ] as const)(
    "refuses an unavailable challenge ($kind, answered=$answered, call=$language)",
    async ({ answered, kind, language, mock, status }) => {
      const { session, user } = await learnerDay({ language });
      const skill = await skillFixture();
      const item = await itemFixture({ content: choiceItemContent(), skillId: skill.id });

      const block = await studySessionBlockFixture({
        kind: "checkpoint",
        payload: {
          checkpoint: {
            ...(kind === "weekly" && language && { call: true }),
            kind,
            mock,
            ...(mock && { mockIdentity: { day: null, fullLength: false } }),
            passMark: 1,
            phase: 0,
            timeLimitMinutes: null,
          },
          itemIds: [item.id],
        },
        sessionId: session.id,
        status,
      });

      if (answered) {
        await attemptFixture({
          fromLesson: false,
          isCorrect: true,
          itemId: item.id,
          skillId: skill.id,
          studySessionId: session.id,
          userId: user.id,
        });
      }

      const view = await getStudySession({ input: {}, sessionId: session.id });

      expect(view.status).toBe("ready");

      const shown =
        view.status === "ready" ? view.session.blocks.find(({ id }) => id === block.id) : undefined;

      expect(shown?.skip).toBeNull();

      await expect(setStudyBlockSkipped(skipInput(block.id))).resolves.toStrictEqual({
        status: "notSkippable",
      });

      await expect(blockRow(block.id)).resolves.toMatchObject({ status });
    },
  );

  it("hides and refuses skip once the admitted writing has an answer", async () => {
    const [{ session, user }, skill] = await Promise.all([learnerDay(), skillFixture()]);
    const item = await itemFixture({ content: choiceItemContent(), skillId: skill.id });
    const admissionId = randomUUID();

    const block = await studySessionBlockFixture({
      kind: "produce",
      payload: {
        itemIds: [item.id],
        writing: { admissionId, draft: null, taskKey: "writing", unit: "answer" },
      },
      sessionId: session.id,
      status: "active",
    });

    const attempt = { itemId: item.id, studySessionId: session.id, userId: user.id };
    await attemptFixture(attempt);

    const read = () => getStudySession({ input: {}, sessionId: session.id });

    await expect(read()).resolves.toMatchObject({
      session: { blocks: [expect.objectContaining({ id: block.id, skip: "offer" })] },
      status: "ready",
    });

    await attemptFixture({ ...attempt, id: getWritingAttemptId({ admissionId, itemId: item.id }) });

    await expect(read()).resolves.toMatchObject({
      session: { blocks: [expect.objectContaining({ id: block.id, skip: null })] },
      status: "ready",
    });

    await expect(setStudyBlockSkipped(skipInput(block.id))).resolves.toStrictEqual({
      status: "notSkippable",
    });
  });

  it("persists a matching work reference before the day has been saved without starting it", async () => {
    const user = await userFixture();
    const { goal } = await sessionGoalFixture({ challengesDone: true, userId: user.id });
    mockSession(user.id);

    const preview = await getSessionPageView({ goalId: goal.id, timeZone: TIME_ZONE });

    expect(preview.status).toBe("unstarted");

    if (preview.status !== "unstarted") {
      throw new Error("Expected a preview");
    }

    const block = preview.day.blocks[0]!;

    expect(block.skip).toBe("offer");

    const target = {
      goalId: goal.id,
      kind: "ref" as const,
      ref: toDayBlockRef(block),
      shownDate: SHOWN_DATE,
    };

    const result = await setStudyBlockSkipped({
      skipRevision: null,
      skipped: true,
      target,
      timeZone: TIME_ZONE,
    });

    expect(result.status).toBe("applied");

    if (result.status !== "applied") {
      throw new Error("Expected a saved day");
    }

    await expect(
      prisma.studySession.findUnique({
        include: { blocks: true },
        where: { id: result.sessionId },
      }),
    ).resolves.toMatchObject({
      blocks: expect.arrayContaining([expect.objectContaining({ status: "skipped" })]),
      startedAt: null,
    });

    const followUps = await owed(user.id);

    expect(followUps.some(({ kind }) => kind === "prepareSession")).toBe(false);
  });

  it("ignores a delayed skip after put-back even after a device answered", async () => {
    const day = await questionDay();
    const skip = skipInput(day.block.id);

    await expect(day.start()).resolves.toMatchObject({ status: "ready" });
    await expect(setStudyBlockSkipped(skip)).resolves.toMatchObject({ status: "applied" });

    const revision = readBlockPayload(await blockRow(day.block.id)).skipRevision;

    await expect(
      setStudyBlockSkipped({ ...skip, skipRevision: revision ?? null, skipped: false }),
    ).resolves.toMatchObject({ status: "applied" });

    await expect(day.answer()).resolves.toMatchObject({ status: "ready" });

    await expect(setStudyBlockSkipped(skip)).resolves.toStrictEqual({ status: "changed" });

    const active = await blockRow(day.block.id);

    expect(active.status).toBe("active");
    expect(active.brainPower).toBe(0);

    const fresh = skipInput(day.block.id, readBlockPayload(active).skipRevision);

    await expect(setStudyBlockSkipped(fresh)).resolves.toStrictEqual({ status: "settled" });

    const completed = await blockRow(day.block.id);

    expect(completed.status).toBe("completed");
    expect(completed.brainPower).toBeGreaterThan(0);
    await expect(setStudyBlockSkipped(fresh)).resolves.toStrictEqual({ status: "unchanged" });

    await expect(setStudyBlockSkipped({ ...fresh, skipped: false })).resolves.toStrictEqual({
      status: "notSkippable",
    });

    await expect(
      prisma.learningEvent.findMany({ where: { kind: "review", userId: day.user.id } }),
    ).resolves.toMatchObject([
      { brainPower: completed.brainPower, correctAnswers: 1, seconds: expect.any(Number) },
    ]);
  });

  it("concurrent starts and skips leave the block skipped and owe one removal settlement", async () => {
    const day = await questionDay();

    await expect(day.start()).resolves.toMatchObject({ status: "ready" });

    const skip = skipInput(day.block.id);

    const [first, second] = await Promise.all([
      setStudyBlockSkipped(skip),
      setStudyBlockSkipped(skip),
      day.start(),
    ]);

    expect([first.status, second.status].toSorted()).toStrictEqual(["applied", "unchanged"]);
    await expect(blockRow(day.block.id)).resolves.toMatchObject({ status: "skipped" });
    await expect(day.start()).resolves.toMatchObject({ status: "blockFinished" });

    const followUps = await owed(day.user.id);

    expect(followUps.filter(({ kind }) => kind === "settleSessionDay")).toHaveLength(1);
  });

  it("settles every committed answer once when answering, finishing and skipping race", async () => {
    const day = await questionDay();

    await expect(day.start()).resolves.toMatchObject({ status: "ready" });
    await expect(day.answer()).resolves.toMatchObject({ status: "ready" });

    const [second] = await Promise.all([
      day.answer(day.items[1]),
      day.finish(),
      setStudyBlockSkipped(skipInput(day.block.id)),
    ]);

    const block = await blockRow(day.block.id);

    expect(block.status).toBe("completed");

    const answers = await prisma.attempt.count({
      where: { fromLesson: false, studySessionId: day.session.id },
    });

    expect(answers).toBe(second.status === "ready" ? 2 : 1);

    await expect(
      prisma.learningEvent.findMany({ where: { kind: "review", userId: day.user.id } }),
    ).resolves.toMatchObject([{ brainPower: block.brainPower, correctAnswers: answers }]);
  });

  it("ends a partial notebook through its own ledger without paying again", async () => {
    const [day, skill] = await Promise.all([learnerDay(), skillFixture()]);
    const item = await itemFixture({ content: choiceItemContent(), skillId: skill.id });

    const missed = await attemptFixture({
      isCorrect: false,
      itemId: item.id,
      skillId: skill.id,
      userId: day.user.id,
    });

    const [mistake, remaining] = await Promise.all([
      mistakeFixture({
        attemptId: missed.id,
        itemId: item.id,
        skillId: skill.id,
        userId: day.user.id,
      }),
      mistakeFixture({ itemId: item.id, skillId: skill.id, userId: day.user.id }),
    ]);

    const block = await studySessionBlockFixture({
      estimatedMinutes: 5,
      kind: "practice",
      payload: { mistakeIds: [mistake.id, remaining.id] },
      sessionId: day.session.id,
    });

    await expect(
      startStudyBlock({ blockId: block.id, input: {}, sessionId: day.session.id }),
    ).resolves.toMatchObject({ status: "ready" });

    async function send(mistakeId: string) {
      const [showing, answer] = await Promise.all([
        mistakeShowing(mistakeId),
        pickInMistake({ mistakeId }),
      ]);

      return answerMistakePractice({
        input: {
          answer,
          attemptId: randomUUID(),
          durationMs: 1500,
          itemId: item.id,
          run: { answerIds: [], blockId: block.id, goalId: day.goal.id },
          showing,
          timeZone: TIME_ZONE,
        },
        mistakeId,
      });
    }

    await expect(send(mistake.id)).resolves.toMatchObject({ status: "ready" });

    const where = { lessonKind: "mistakePractice", userId: day.user.id };
    const paid = await prisma.learningEvent.findMany({ where });

    expect(paid).toHaveLength(1);
    expect(paid[0]!.brainPower).toBeGreaterThan(0);
    await expect(blockRow(block.id)).resolves.toMatchObject({ status: "active" });

    await expect(setStudyBlockSkipped(skipInput(block.id))).resolves.toStrictEqual({
      status: "settled",
    });

    await expect(setStudyBlockSkipped(skipInput(block.id))).resolves.toStrictEqual({
      status: "unchanged",
    });

    await expect(send(remaining.id)).resolves.toStrictEqual({ status: "notFound" });
    await expect(blockRow(block.id)).resolves.toMatchObject({ brainPower: 0, status: "completed" });
    await expect(prisma.learningEvent.findMany({ where })).resolves.toStrictEqual(paid);

    await expect(prisma.mistake.findUnique({ where: { id: remaining.id } })).resolves.toMatchObject(
      { status: "open" },
    );
  });

  it("keeps the skipped mission unfinished, and a zero-study skipped day has no ring or summary", async () => {
    const { goal, session, user } = await learnerDay();

    const block = await studySessionBlockFixture({
      estimatedMinutes: 20,
      kind: "review",
      sessionId: session.id,
    });

    await prisma.studySession.update({
      data: {
        missions: {
          picks: [{ anchor: { blockKind: "review" }, kind: "review", total: 1 }],
          version: 1,
        },
      },
      where: { id: session.id },
    });

    await expect(
      startStudyBlock({ blockId: block.id, input: {}, sessionId: session.id }),
    ).resolves.toMatchObject({ status: "ready" });

    await expect(setStudyBlockSkipped(skipInput(block.id))).resolves.toMatchObject({
      status: "applied",
    });

    const day = await settleSessionDay({
      sessionId: session.id,
      timeZone: TIME_ZONE,
      userId: user.id,
    });

    expect(day.sessionCompleted).toBe(false);
    expect(day.fullMealPaid).toBe(false);

    expect(day.missions).toStrictEqual([
      expect.objectContaining({ kind: "review", status: "todo" }),
    ]);

    expect(day.missions[0]?.opens).toBeUndefined();

    const [followUps, week] = await Promise.all([
      owed(user.id),
      loadStudyWeek({ goal, localDate: SESSION_TODAY }),
    ]);

    expect(followUps.map(({ kind }) => kind)).not.toContain("rememberSession");

    expect(week.days.find(({ isToday }) => isToday)).toMatchObject({
      hitGoal: false,
      studied: false,
    });

    await expect(
      getSessionPageView({ goalId: goal.id, timeZone: TIME_ZONE }),
    ).resolves.toMatchObject({ session: { state: "ahead" }, status: "ready" });

    await expect(
      getStudySessionSummary({ input: {}, sessionId: session.id }),
    ).resolves.toStrictEqual({ status: "notFound" });

    await expect(
      openStudyBlock({ target: { kind: "next", sessionId: session.id } }),
    ).resolves.toStrictEqual({ opening: { kind: "today" }, status: "ready" });
  });

  it("does not put back a skipped block after another activity closes the day", async () => {
    const { session, user } = await learnerDay({ plannedMinutes: 5 });

    const [block] = await Promise.all([
      studySessionBlockFixture({
        estimatedMinutes: 3,
        kind: "review",
        position: 0,
        sessionId: session.id,
      }),
      studySessionBlockFixture({
        completedAt: SESSION_NOW,
        estimatedMinutes: 2,
        position: 1,
        sessionId: session.id,
        status: "completed",
      }),
    ]);

    await expect(setStudyBlockSkipped(skipInput(block.id))).resolves.toMatchObject({
      status: "applied",
    });

    const revision = readBlockPayload(await blockRow(block.id)).skipRevision ?? null;

    await expect(
      settleSessionDay({ sessionId: session.id, timeZone: TIME_ZONE, userId: user.id }),
    ).resolves.toMatchObject({ sessionCompleted: true });

    await expect(
      setStudyBlockSkipped({ ...skipInput(block.id, revision), skipped: false }),
    ).resolves.toStrictEqual({ status: "notSkippable" });
  });

  it("keeps a skip made after the plan snapshot when the plan is undone", async () => {
    const { goal, session, user } = await learnerDay();
    const block = await studySessionBlockFixture({ sessionId: session.id });
    const day = { goalId: goal.id, localDate: SESSION_TODAY, userId: user.id };
    const snapshot = await captureDaySession({ ...day, tx: prisma });

    expect(snapshot).not.toBeNull();

    await expect(setStudyBlockSkipped(skipInput(block.id))).resolves.toMatchObject({
      status: "applied",
    });

    await prisma.$transaction(async (tx) => {
      const locked = await lockDaySession({ ...day, snapshot: snapshot!, tx });
      await restoreDaySession({ session: locked!, snapshot: snapshot!, tx });
    });

    await expect(blockRow(block.id)).resolves.toMatchObject({
      payload: { skippedAt: SESSION_NOW.toISOString() },
      status: "skipped",
    });
  });

  it.each([
    { closed: false, firstExtraLesson: 2 },
    { closed: true, firstExtraLesson: 0 },
  ])(
    "offers the earliest eligible lessons in plan order (day closed: $closed)",
    async ({ closed, firstExtraLesson }) => {
      const user = await userFixture();

      const { goal, lessons, planItems } = await sessionGoalFixture({
        challengesDone: true,
        itemsPerSkill: 0,
        lessons: 4,
        userId: user.id,
      });

      mockSession(user.id);

      const session = await studySessionFixture({
        goalId: goal.id,
        localDate: SESSION_TODAY,
        plannedMinutes: 10,
        userId: user.id,
      });

      const blocks = await Promise.all(
        lessons
          .slice(0, 2)
          .map((lesson, index) =>
            studySessionBlockFixture({
              estimatedMinutes: 5,
              lessonId: lesson.id,
              payload: { planItemId: planItems[index]!.id, title: lesson.title },
              position: index,
              sessionId: session.id,
            }),
          ),
      );

      if (closed) {
        await studySessionBlockFixture({
          completedAt: SESSION_NOW,
          estimatedMinutes: 2,
          kind: "practice",
          position: blocks.length,
          sessionId: session.id,
          status: "completed",
        });
      }

      for (const block of blocks) {
        // oxlint-disable-next-line no-await-in-loop -- one skip at a time, as a learner taps them.
        await setStudyBlockSkipped(skipInput(block.id));
      }

      await expect(
        settleSessionDay({ sessionId: session.id, timeZone: TIME_ZONE, userId: user.id }),
      ).resolves.toMatchObject({ sessionCompleted: closed });

      const [sessionView, pageView] = await Promise.all([
        getStudySession({ input: {}, sessionId: session.id }),
        getSessionPageView({ blockId: blocks[0]!.id }),
      ]);

      if (sessionView.status !== "ready" || pageView.status !== "ready") {
        throw new Error("Expected the saved day to be visible");
      }

      const { extraTime } = sessionView.session;
      const expected = lessons.slice(firstExtraLesson, firstExtraLesson + 2);

      expect(extraTime.available).toBe(true);

      expect(extraTime.lessons.slice(0, 2).map(({ title }) => title)).toStrictEqual(
        expected.map(({ title }) => title),
      );

      expect(pageView.session.extraTime).toStrictEqual(extraTime);

      await expect(addExtraStudyBlock({ input: {}, sessionId: session.id })).resolves.toMatchObject(
        { block: { lessonId: lessons[firstExtraLesson]!.id }, status: "ready" },
      );

      const appended = await prisma.studySessionBlock.findMany({
        orderBy: { position: "asc" },
        take: expected.length,
        where: { position: { gte: blocks.length + Number(closed) }, sessionId: session.id },
      });

      expect(appended.map(({ lessonId }) => lessonId)).toStrictEqual(expected.map(({ id }) => id));
    },
  );
});
