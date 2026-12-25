import { randomUUID } from "node:crypto";
import { gradeTypedAnswer } from "@zoonk/ai/tasks/grading/grade-typed-answer";
import { db, eq, foundRow, matching, tables } from "@zoonk/db";
import { activityContentFixtures } from "@zoonk/testing/fixtures/activity-contents";
import { goalFixture, planFixture, planItemFixture } from "@zoonk/testing/fixtures/goals";
import { attemptFixture } from "@zoonk/testing/fixtures/learner";
import { learningProfileFixture } from "@zoonk/testing/fixtures/learning-profiles";
import { libraryLessonFixture } from "@zoonk/testing/fixtures/library-lessons";
import { playableLessonFixture } from "@zoonk/testing/fixtures/playable-lessons";
import {
  studySessionBlockFixture,
  studySessionFixture,
} from "@zoonk/testing/fixtures/study-sessions";
import { usageRecordsFixture } from "@zoonk/testing/fixtures/usage";
import { userFixture } from "@zoonk/testing/fixtures/users";
import { MS_PER_DAY } from "@zoonk/utils/date";
import { describe, expect, it, vi } from "vitest";
import { runDeferredWork } from "../_test-utils/deferred-work";
import { freezeClock } from "../_test-utils/frozen-clock";
import {
  LEARNER_LOCK,
  holdLearnerLock,
  waitForBlockedStatement,
} from "../_test-utils/learner-lock";
import { mockSession } from "../_test-utils/mock-session";
import { trackServerEvent } from "../analytics/server";
import { readGoalOpening } from "../goals/read-goal-opening";
import { answerMistakePractice } from "../mistakes/answer-mistake-practice";
import { readBlockPayload } from "../sessions/block-payload";
import { startStudyBlock } from "../sessions/start-study-block";
import { lessonRunFixture } from "./_test-utils/lesson-run-fixture";
import { setupPlayableLesson, stepOfKind } from "./_test-utils/playable-lesson-setup";
import { typedGrade } from "./_test-utils/typed-grade";
import { checkLessonStep } from "./check-lesson-step";
import { type LessonStepAnswer } from "./contract";
import { startLibraryLesson } from "./start-library-lesson";
import { updateLessonClock } from "./update-lesson-clock";

const TIME_ZONE = "America/Sao_Paulo";

function start(lessonId: string, studySessionId?: string) {
  return startLibraryLesson({ input: { studySessionId, timeZone: TIME_ZONE }, lessonId });
}

function timelineAnswer(moon: number, cleo: number): LessonStepAnswer {
  return {
    answer: {
      kind: "timeline",
      placements: [
        { id: "moon", year: moon },
        { id: "cleo", year: cleo },
      ],
    },
    kind: "activity",
  };
}

async function opening(goalId: string) {
  return readGoalOpening(foundRow(await db.query.goals.findFirst({ where: { id: goalId } })));
}

describe(startLibraryLesson, () => {
  it("needs a session", async () => {
    mockSession(null);

    await expect(start(randomUUID())).resolves.toStrictEqual({ status: "unauthorized" });
  });

  it("opens a run in the ledger, still unfinished", async () => {
    const { lesson, user } = await setupPlayableLesson();

    const outcome = await start(lesson.id);

    expect(outcome.status).toBe("started");

    const runId = outcome.status === "started" ? outcome.run.runId : "";
    const run = foundRow(await db.query.learningEvents.findFirst({ where: { id: runId } }));

    expect(run).toMatchObject({
      contentIds: { lessonId: lesson.id },
      endedAt: null,
      kind: "lesson",
      lessonKind: "library",
      titleSnapshot: lesson.title,
      userId: user.id,
    });

    expect(outcome.status === "started" && outcome.run.startedAt).toBe(run.startedAt.toISOString());
  });

  it("counts a lesson opened from a goal for that goal, not for the active one or a stranger's", async () => {
    const [{ lesson, user }, stranger] = await Promise.all([setupPlayableLesson(), userFixture()]);

    const [active, waiting, foreign] = await Promise.all([
      goalFixture({ userId: user.id }),
      goalFixture({ userId: user.id }),
      goalFixture({ userId: stranger.id }),
    ]);

    await learningProfileFixture({ activeGoalId: active.id, userId: user.id });

    const startFrom = async (goalId?: string) => {
      const outcome = await startLibraryLesson({
        input: { goalId, timeZone: TIME_ZONE },
        lessonId: lesson.id,
      });

      const id = outcome.status === "started" ? outcome.run.runId : "";
      return db.query.learningEvents.findFirst({ where: { id } }).then(foundRow);
    };

    const first = await startFrom(foreign.id);
    const resumed = await startFrom(waiting.id);

    expect(first.goalId).toBe(active.id);
    expect(resumed).toMatchObject({ goalId: waiting.id, id: first.id });
    await expect(startFrom()).resolves.toMatchObject({ goalId: waiting.id, id: first.id });
  });

  it("counts a lesson tried before its goals existed as each goal's start once that goal opens it", async () => {
    const { lesson, user } = await setupPlayableLesson();
    const tried = await start(lesson.id);
    const triedId = tried.status === "started" ? tried.run.runId : "";
    const triedRun = foundRow(await db.query.learningEvents.findFirst({ where: { id: triedId } }));

    const goal = { openingLessonId: lesson.id, planRevealedAt: null, userId: user.id };
    const [first, second] = await Promise.all([goalFixture(goal), goalFixture(goal)]);

    const openFor = async (goalId: string) => {
      await db
        .insert(tables.userLearningProfiles)
        .values({ activeGoalId: goalId, userId: user.id })
        .onConflictDoUpdate({
          set: { activeGoalId: goalId },
          target: tables.userLearningProfiles.userId,
        });

      const opened = await start(lesson.id);
      return opened.status === "started" ? opened.run.runId : "";
    };

    await expect(opening(first.id)).resolves.toMatchObject({ started: false });

    await expect(openFor(first.id)).resolves.toBe(triedId);
    await expect(opening(first.id)).resolves.toMatchObject({ started: true });
    await expect(opening(second.id)).resolves.toMatchObject({ started: false });

    await expect(openFor(second.id)).resolves.toBe(triedId);
    await expect(opening(second.id)).resolves.toMatchObject({ started: true });
    await expect(opening(first.id)).resolves.toMatchObject({ started: true });

    const [run, usage] = await Promise.all([
      db.query.learningEvents.findFirst({ where: { id: triedId } }).then(foundRow),
      db.$count(
        tables.usageRecords,
        matching.usageRecords({ kind: "lessonStart", targetId: lesson.id, userId: user.id }),
      ),
    ]);

    expect(run).toMatchObject({ goalId: second.id, startedAt: triedRun.startedAt });
    expect(usage).toBe(1);
  });

  it("resumes one run across concurrent starts and counts the lesson once", async () => {
    const { lesson, user } = await setupPlayableLesson();

    const outcomes = await Promise.all(Array.from({ length: 12 }, () => start(lesson.id)));
    const runIds = outcomes.map((outcome) => outcome.status === "started" && outcome.run.runId);

    expect(runIds).not.toContain(false);
    expect(new Set(runIds).size).toBe(1);

    const [runs, usage] = await Promise.all([
      db.$count(tables.learningEvents, eq(tables.learningEvents.userId, user.id)),
      db.$count(
        tables.usageRecords,
        matching.usageRecords({ kind: "lessonStart", targetId: lesson.id, userId: user.id }),
      ),
    ]);

    expect({ runs, usage }).toStrictEqual({ runs: 1, usage: 1 });
  });

  it("invalidates owned plan inputs once for a new run and never again when it resumes", async () => {
    const { lesson, user } = await setupPlayableLesson();
    const goal = await goalFixture({ userId: user.id });
    const plan = await planFixture({ goalId: goal.id });

    await expect(start(lesson.id)).resolves.toMatchObject({ status: "started" });

    const [firstPlan, firstUser] = await Promise.all([
      db.query.plans.findFirst({ where: { id: plan.id } }).then(foundRow),
      db.query.users.findFirst({ where: { id: user.id } }).then(foundRow),
    ]);

    expect(firstPlan.inputVersion).toBe(1);
    expect(firstPlan.version).toBe(plan.version);

    await expect(start(lesson.id)).resolves.toMatchObject({ status: "started" });

    await expect(
      db.query.plans.findFirst({ where: { id: plan.id } }).then(foundRow),
    ).resolves.toStrictEqual(firstPlan);

    await expect(
      db.query.users.findFirst({ where: { id: user.id } }).then(foundRow),
    ).resolves.toStrictEqual(firstUser);
  });

  it("resumes the open run with its answers in order, and Hyperdrive as it stood when it started", async () => {
    const { lesson, steps, user } = await setupPlayableLesson();
    const check = stepOfKind(steps, "check");
    const typed = stepOfKind(steps, "typedAnswer");
    const first = await start(lesson.id);

    expect(first.status === "started" && first.run.answers).toStrictEqual([]);

    const startedAt = Date.now();

    await Promise.all([
      attemptFixture({ answeredAt: new Date(startedAt + 1000), stepId: check.id, userId: user.id }),
      attemptFixture({
        answeredAt: new Date(startedAt + 2000),
        isCorrect: false,
        stepId: typed.id,
        userId: user.id,
      }),
    ]);

    const resumed = await start(lesson.id);

    expect(resumed.status === "started" && resumed.run).toMatchObject({
      answers: [
        { answeredAt: new Date(startedAt + 1000).toISOString(), isCorrect: true, stepId: check.id },
        { isCorrect: false, stepId: typed.id },
      ],
      hyperdrive: { knownStepIds: [], streak: 0 },
      runId: first.status === "started" ? first.run.runId : "",
    });
  });

  it("keeps timeline guesses through a miss and retry, and keeps an earlier order-only result", async () => {
    const { lesson, steps, user } = await setupPlayableLesson({
      steps: [{ content: activityContentFixtures.timeline, kind: "activity" }, "summary"],
    });

    const stepId = stepOfKind(steps, "activity").id;
    const first = await start(lesson.id);
    const runId = first.status === "started" ? first.run.runId : "";

    const legacy = {
      answer: { ids: ["cleo", "moon"], kind: "order" as const },
      kind: "activity" as const,
    };

    const wrong = timelineAnswer(-2000, -3000);
    const right = timelineAnswer(2000, -50);

    const input = {
      answer: wrong,
      attemptId: randomUUID(),
      durationMs: 8000,
      runId,
      timeZone: TIME_ZONE,
    };

    await expect(
      checkLessonStep({ input: { ...input, answer: legacy }, stepId }),
    ).resolves.toMatchObject({ status: "invalid" });

    const missed = await checkLessonStep({ input, stepId });

    expect(missed).toMatchObject({
      result: { isCorrect: false, savedMistake: true },
      status: "checked",
    });

    await expect(
      checkLessonStep({ input: { ...input, answer: right }, stepId }),
    ).resolves.toMatchObject(missed);

    const mistake = foundRow(
      await db.query.mistakes.findFirst({ where: { stepId, userId: user.id } }),
    );

    const practice = {
      input: {
        answer: wrong,
        attemptId: randomUUID(),
        durationMs: 2000,
        stepId,
        timeZone: TIME_ZONE,
      },
      mistakeId: mistake.id,
    };

    await expect(
      answerMistakePractice({ ...practice, input: { ...practice.input, answer: legacy } }),
    ).resolves.toMatchObject({ status: "invalidItem" });

    const tried = await answerMistakePractice(practice);

    expect(tried).toMatchObject({
      feedback: { isCorrect: false, lessonResult: { expected: { answer: { kind: "timeline" } } } },
      status: "ready",
    });

    await expect(
      answerMistakePractice({ ...practice, input: { ...practice.input, answer: right } }),
    ).resolves.toMatchObject(tried);

    await expect(
      answerMistakePractice({
        ...practice,
        input: { ...practice.input, answer: right, attemptId: randomUUID() },
      }),
    ).resolves.toMatchObject({ feedback: { isCorrect: true }, status: "ready" });

    await expect(
      checkLessonStep({ input: { ...input, answer: right, attemptId: randomUUID() }, stepId }),
    ).resolves.toMatchObject({ result: { isCorrect: true }, status: "checked" });

    await attemptFixture({
      answer: legacy,
      answeredAt: new Date(Date.now() + 1000),
      isCorrect: true,
      stepId,
      userId: user.id,
    });

    const resumed = await start(lesson.id);

    expect(resumed.status === "started" && resumed.run.answers).toMatchObject([
      { answer: wrong, result: { isCorrect: false } },
      { answer: right, result: { isCorrect: true } },
      {
        answer: legacy,
        result: {
          expected: { answer: legacy.answer },
          feedback: expect.any(String),
          isCorrect: true,
        },
      },
    ]);
  });

  it("brings back each answer with what the learner answered and the result it was saved with", async () => {
    const { lesson, steps, user } = await setupPlayableLesson({
      steps: ["check", "activity", "typedAnswer", "spokenAnswer", "summary"],
    });

    const first = await start(lesson.id);
    const runId = first.status === "started" ? first.run.runId : "";
    const typedId = stepOfKind(steps, "typedAnswer").id;
    const typedAttemptId = randomUUID();

    const answer = async (stepId: string, given: LessonStepAnswer, attemptId?: string) => {
      const outcome = await checkLessonStep({
        input: { answer: given, attemptId, durationMs: 8000, runId, timeZone: TIME_ZONE },
        stepId,
      });

      return outcome.status === "checked" ? outcome.result : null;
    };

    vi.mocked(gradeTypedAnswer)
      .mockResolvedValueOnce(typedGrade({ feedback: "Only half.", isCorrect: false, score: 0.4 }))
      .mockResolvedValueOnce(typedGrade({ feedback: "Both ideas.", isCorrect: true, score: 0.9 }));

    const checkId = stepOfKind(steps, "check").id;
    const missedCheck = await answer(checkId, { kind: "check", optionId: "path" });
    const rightCheck = await answer(checkId, { kind: "check", optionId: "likely" });
    const numeric = { answer: { kind: "numeric", value: 5 }, kind: "activity" } as const;
    const activity = await answer(stepOfKind(steps, "activity").id, numeric);
    const missedText = "It's where the electron is";
    const missedTyped = { kind: "typedAnswer", text: missedText } as const;
    await answer(typedId, missedTyped, typedAttemptId);
    const replayedTyped = await answer(typedId, missedTyped, typedAttemptId);
    const rightText = "We only know where it probably is";
    await answer(typedId, { kind: "typedAnswer", text: rightText });

    const spokenId = stepOfKind(steps, "spokenAnswer").id;
    const transcript = "The electron is a crowd";

    await attemptFixture({
      answer: { kind: "spoken", transcript },
      answeredAt: new Date(Date.now() + 1000),
      isCorrect: false,
      score: 0.5,
      stepId: spokenId,
      userId: user.id,
    });

    await attemptFixture({
      answer: { selectedIndex: 0 },
      answeredAt: new Date(Date.now() + 2000),
      score: 1,
      stepId: checkId,
      userId: user.id,
    });

    const resumed = await start(lesson.id);
    const answers = resumed.status === "started" ? resumed.run.answers : [];
    const restored = { savedMistake: false };

    const fromSaved = {
      ...restored,
      checked: true,
      corrections: [],
      expected: null,
      feedback: null,
      keyPoints: null,
      spelling: null,
    };

    const expected = [
      {
        answer: { kind: "check", optionId: "path" },
        isCorrect: false,
        result: { ...missedCheck, ...restored, answerText: "The electron's exact path" },
        stepId: checkId,
      },
      {
        answer: { kind: "check", optionId: "likely" },
        isCorrect: true,
        result: {
          ...rightCheck,
          ...restored,
          answerText: "Where the electron is most likely to be found",
        },
        stepId: checkId,
      },
      {
        answer: numeric,
        isCorrect: true,
        result: { ...activity, ...restored, answerText: "5\u00A0°C" },
        stepId: stepOfKind(steps, "activity").id,
      },
      {
        answer: missedTyped,
        isCorrect: false,
        result: { ...replayedTyped, ...restored, answerText: missedText },
        stepId: typedId,
      },
      {
        answer: { kind: "typedAnswer", text: rightText },
        isCorrect: true,
        result: {
          ...fromSaved,
          answerText: rightText,
          correctAnswer: null,
          isCorrect: true,
          score: 0.9,
        },
        stepId: typedId,
      },
      {
        answer: null,
        isCorrect: false,
        result: {
          ...fromSaved,
          answerText: transcript,
          correctAnswer: "The electron is a cloud",
          isCorrect: false,
          score: 0.5,
        },
        stepId: spokenId,
      },
      {
        answer: null,
        isCorrect: true,
        result: { ...fromSaved, answerText: null, correctAnswer: null, isCorrect: true, score: 1 },
        stepId: checkId,
      },
    ];

    expect(answers).toStrictEqual(
      expected.map((item) => ({ ...item, answeredAt: expect.any(String) })),
    );

    expect(replayedTyped).toMatchObject({
      correctAnswer: expect.any(String),
      feedback: null,
      keyPoints: null,
      score: 0.4,
    });
  });

  it("continues a lesson left unfinished days ago in a new run, with today's Hyperdrive", async () => {
    const { lesson, steps, user } = await setupPlayableLesson();
    const check = stepOfKind(steps, "check");
    const earlier = await playableLessonFixture({ steps: ["check", "typedAnswer"] });

    const [yesterday, today] = await Promise.all([
      studySessionFixture({ userId: user.id }),
      studySessionFixture({ userId: user.id }),
    ]);

    const leftAt = Date.now() - 2 * MS_PER_DAY;

    const left = await lessonRunFixture({
      lessonId: lesson.id,
      startedAt: new Date(leftAt),
      studySessionId: yesterday.id,
      userId: user.id,
    });

    await Promise.all([
      attemptFixture({
        answeredAt: new Date(leftAt + 1000),
        stepId: check.id,
        studySessionId: yesterday.id,
        userId: user.id,
      }),
      studySessionBlockFixture({ lessonId: lesson.id, sessionId: today.id }),
      ...earlier.steps.map((step, index) =>
        attemptFixture({
          answeredAt: new Date(Date.now() - (10 - index) * 1000),
          stepId: step.id,
          studySessionId: today.id,
          userId: user.id,
        }),
      ),
    ]);

    const outcome = await start(lesson.id, today.id);

    expect(outcome.status === "started" && outcome.run).toMatchObject({
      answers: [
        { answeredAt: new Date(leftAt + 1000).toISOString(), isCorrect: true, stepId: check.id },
      ],
      hyperdrive: { knownStepIds: [check.id], streak: 2 },
    });

    expect(outcome.status === "started" && outcome.run.runId).not.toBe(left.id);
  });

  it("starts over a lesson left more than a week ago, or one finished since", async () => {
    const [stale, finished] = await Promise.all([setupPlayableLesson(), setupPlayableLesson()]);

    const leave = async ({ daysAgo, setup }: { daysAgo: number; setup: typeof stale }) => {
      const startedAt = new Date(Date.now() - daysAgo * MS_PER_DAY);
      await lessonRunFixture({ lessonId: setup.lesson.id, startedAt, userId: setup.user.id });

      await attemptFixture({
        answeredAt: new Date(startedAt.getTime() + 1000),
        stepId: stepOfKind(setup.steps, "check").id,
        userId: setup.user.id,
      });
    };

    await Promise.all([
      leave({ daysAgo: 8, setup: stale }),
      leave({ daysAgo: 2, setup: finished }),
      lessonRunFixture({
        endedAt: new Date(Date.now() - MS_PER_DAY),
        lessonId: finished.lesson.id,
        startedAt: new Date(Date.now() - MS_PER_DAY - 60_000),
        userId: finished.user.id,
      }),
    ]);

    mockSession(stale.user.id);
    const staleRun = await start(stale.lesson.id);

    mockSession(finished.user.id);
    const replay = await start(finished.lesson.id);

    expect(staleRun.status === "started" && staleRun.run.answers).toStrictEqual([]);
    expect(replay.status === "started" && replay.run.answers).toStrictEqual([]);
  });

  it("opens a new run once the last one finished, without counting the lesson again", async () => {
    const { lesson, user } = await setupPlayableLesson();

    const first = await start(lesson.id);
    const firstRunId = first.status === "started" ? first.run.runId : "";

    await db
      .update(tables.learningEvents)
      .set({ endedAt: new Date() })
      .where(eq(tables.learningEvents.id, firstRunId));

    const second = await start(lesson.id);

    expect(second.status === "started" && second.run.runId).not.toBe(firstRunId);

    await expect(
      db.$count(
        tables.usageRecords,
        matching.usageRecords({ kind: "lessonStart", targetId: lesson.id, userId: user.id }),
      ),
    ).resolves.toBe(1);
  });

  it("marks a run a replay once the learner finished the lesson, resumed or not", async () => {
    const { lesson } = await setupPlayableLesson();

    const first = await start(lesson.id);
    const resumed = await start(lesson.id);
    const firstRunId = first.status === "started" ? first.run.runId : "";

    await db
      .update(tables.learningEvents)
      .set({ endedAt: new Date() })
      .where(eq(tables.learningEvents.id, firstRunId));

    const replay = await start(lesson.id);
    const replayResumed = await start(lesson.id);

    expect(
      [first, resumed, replay, replayResumed].map(
        (outcome) => outcome.status === "started" && outcome.run.replay,
      ),
    ).toStrictEqual([false, false, true, true]);
  });

  it("starts a session block inside its session and continues the session's Hyperdrive", async () => {
    const { lesson, user } = await setupPlayableLesson();
    const earlier = await playableLessonFixture();
    const session = await studySessionFixture({ userId: user.id });
    await studySessionBlockFixture({ lessonId: lesson.id, sessionId: session.id });

    await Promise.all(
      earlier.steps
        .filter((step) => step.kind === "check" || step.kind === "typedAnswer")
        .map((step, index) =>
          attemptFixture({
            answeredAt: new Date(Date.now() - (10 - index) * 1000),
            stepId: step.id,
            studySessionId: session.id,
            userId: user.id,
          }),
        ),
    );

    const outcome = await start(lesson.id, session.id);
    const runId = outcome.status === "started" ? outcome.run.runId : "";
    const run = foundRow(await db.query.learningEvents.findFirst({ where: { id: runId } }));

    expect(run.contentIds).toMatchObject({ lessonId: lesson.id, studySessionId: session.id });

    expect(outcome.status === "started" && outcome.run.hyperdrive).toStrictEqual({
      knownStepIds: [],
      streak: 2,
    });
  });

  it("counts a lesson played in a goal's session as that goal's, whichever goal is active", async () => {
    const { lesson, user } = await setupPlayableLesson();

    const [active, other] = await Promise.all([
      goalFixture({ userId: user.id }),
      goalFixture({ userId: user.id }),
    ]);

    const session = await studySessionFixture({ goalId: other.id, userId: user.id });

    await Promise.all([
      learningProfileFixture({ activeGoalId: active.id, userId: user.id }),
      studySessionBlockFixture({ lessonId: lesson.id, sessionId: session.id }),
    ]);

    const outcome = await start(lesson.id, session.id);
    const runId = outcome.status === "started" ? outcome.run.runId : "";

    await expect(
      db.query.learningEvents.findFirst({ where: { id: runId } }).then(foundRow),
    ).resolves.toMatchObject({ goalId: other.id });
  });

  it("keeps concurrent starts of one lesson in their requested sessions", async () => {
    freezeClock();
    vi.setSystemTime(new Date("2026-11-08T12:00:00Z"));
    const { lesson, user } = await setupPlayableLesson();

    async function makeBlock() {
      const goal = await goalFixture({ userId: user.id });
      const session = await studySessionFixture({ goalId: goal.id, userId: user.id });
      const block = await studySessionBlockFixture({ lessonId: lesson.id, sessionId: session.id });

      return {
        goalId: goal.id,
        open: () =>
          startStudyBlock({
            blockId: block.id,
            input: { timeZone: TIME_ZONE },
            sessionId: session.id,
          }),
        sessionId: session.id,
        start: async () => {
          const result = await start(lesson.id, session.id);

          if (result.status !== "started" || !result.run.clockId) {
            throw new Error("Expected a running lesson clock");
          }

          return {
            clockId: result.run.clockId,
            runId: result.run.runId,
            sessionId: result.run.sessionId,
          };
        },
        timing: async () =>
          readBlockPayload(
            foundRow(await db.query.studySessionBlocks.findFirst({ where: { id: block.id } })),
          ).timing,
      };
    }

    const [a, b] = await Promise.all([makeBlock(), makeBlock()]);
    await planFixture({ goalId: a.goalId });
    await a.open();
    const { runId } = await a.start();
    vi.advanceTimersByTime(60_000);
    await b.open();

    // Both starts read A before B gets the lock first and moves the run.
    async function queueStarts() {
      const held = holdLearnerLock({ userId: user.id });
      const pid = await held.pid;

      try {
        const startB = b.start();
        await waitForBlockedStatement(pid, LEARNER_LOCK);
        const startA = a.start();
        await waitForBlockedStatement(pid, LEARNER_LOCK, 2);
        vi.advanceTimersByTime(30_000);
        return [startB, startA] as const;
      } finally {
        held.release();
        await held.done;
      }
    }

    const [fromB, fromA] = await Promise.all(await queueStarts());

    expect(fromB).toMatchObject({ runId, sessionId: b.sessionId });
    expect(fromA).toMatchObject({ runId, sessionId: a.sessionId });
    expect(fromA.clockId).not.toBe(fromB.clockId);

    await expect(
      updateLessonClock({
        input: { clockId: fromB.clockId, runId, sequence: 1, state: "paused" },
        lessonId: lesson.id,
      }),
    ).resolves.toMatchObject({ status: "ignored" });

    const [timingA, timingB, run, claims] = await Promise.all([
      a.timing(),
      b.timing(),
      db.query.learningEvents.findFirst({ where: { id: runId } }).then(foundRow),
      db.$count(
        tables.usageRecords,
        matching.usageRecords({ kind: "lessonStart", userId: user.id }),
      ),
    ]);

    expect(timingA).toMatchObject({
      activeAt: new Date().toISOString(),
      clock: { id: fromA.clockId, runId },
      elapsedMs: 60_000,
    });

    expect(timingB).toMatchObject({ activeAt: null, clock: null, elapsedMs: 30_000 });
    expect(run).toMatchObject({ contentIds: { studySessionId: a.sessionId }, goalId: a.goalId });
    expect(claims).toBe(1);
  });

  it("moves a lesson left open in one goal's session to the goal whose setup reopens it, and back", async () => {
    freezeClock();
    vi.setSystemTime(new Date("2026-11-08T12:00:00Z"));
    const { lesson, user } = await setupPlayableLesson();

    const [inSession, fromSetup] = await Promise.all([
      goalFixture({ userId: user.id }),
      goalFixture({ userId: user.id }),
    ]);

    const session = await studySessionFixture({ goalId: inSession.id, userId: user.id });

    const [block] = await Promise.all([
      studySessionBlockFixture({ lessonId: lesson.id, sessionId: session.id }),
      planFixture({ goalId: inSession.id }),
    ]);

    const blockTiming = async () =>
      readBlockPayload(
        foundRow(await db.query.studySessionBlocks.findFirst({ where: { id: block.id } })),
      ).timing;

    await start(lesson.id);

    await startStudyBlock({
      blockId: block.id,
      input: { timeZone: TIME_ZONE },
      sessionId: session.id,
    });

    await start(lesson.id, session.id);
    vi.advanceTimersByTime(60_000);

    const moved = await startLibraryLesson({
      input: { goalId: fromSetup.id, timeZone: TIME_ZONE },
      lessonId: lesson.id,
    });

    if (moved.status !== "started" || !moved.run.clockId) {
      throw new Error("Expected a running lesson clock");
    }

    const { clockId, runId } = moved.run;
    vi.advanceTimersByTime(60_000);

    expect(moved.run.sessionId).toBeNull();
    await expect(blockTiming()).resolves.toMatchObject({ activeAt: null, elapsedMs: 60_000 });

    const run = foundRow(await db.query.learningEvents.findFirst({ where: { id: runId } }));

    expect(run.goalId).toBe(fromSetup.id);
    expect(run.contentIds).not.toHaveProperty("studySessionId");
    expect(run.contentIds).not.toHaveProperty("clockBlockId");

    await expect(
      updateLessonClock({
        input: { clockId, runId, sequence: 1, state: "paused" },
        lessonId: lesson.id,
      }),
    ).resolves.toMatchObject({ status: "updated" });

    const back = await start(lesson.id, session.id);

    expect(back).toMatchObject({ run: { runId, sessionId: session.id }, status: "started" });
    await expect(blockTiming()).resolves.toMatchObject({ elapsedMs: 120_000 });

    await expect(
      db.query.learningEvents.findFirst({ where: { id: runId } }).then(foundRow),
    ).resolves.toMatchObject({
      contentIds: { clockBlockId: block.id, studySessionId: session.id },
      goalId: inSession.id,
    });
  });

  it("keeps a goal's setup start in that goal when a session start moves the lesson first", async () => {
    const { lesson, user } = await setupPlayableLesson();

    const [inSession, fromSetup] = await Promise.all([
      goalFixture({ userId: user.id }),
      goalFixture({ userId: user.id }),
    ]);

    const session = await studySessionFixture({ goalId: inSession.id, userId: user.id });
    await studySessionBlockFixture({ lessonId: lesson.id, sessionId: session.id });

    const fromGoal = () =>
      startLibraryLesson({
        input: { goalId: fromSetup.id, timeZone: TIME_ZONE },
        lessonId: lesson.id,
      });

    const begun = await fromGoal();

    // The setup start reads the run still in its goal, then waits behind the session start.
    async function queueStarts() {
      const held = holdLearnerLock({ userId: user.id });
      const pid = await held.pid;

      try {
        const inA = start(lesson.id, session.id);
        await waitForBlockedStatement(pid, LEARNER_LOCK);
        const inB = fromGoal();
        await waitForBlockedStatement(pid, LEARNER_LOCK, 2);
        return [inA, inB] as const;
      } finally {
        held.release();
        await held.done;
      }
    }

    const [inA, inB] = await Promise.all(await queueStarts());
    const runId = begun.status === "started" ? begun.run.runId : "";

    expect(inA).toMatchObject({ run: { runId, sessionId: session.id }, status: "started" });
    expect(inB).toMatchObject({ run: { runId, sessionId: null }, status: "started" });

    await expect(
      db.query.learningEvents.findFirst({ where: { id: runId } }).then(foundRow),
    ).resolves.toMatchObject({ goalId: fromSetup.id });
  });

  it("plays outside a session the lesson isn't part of, or someone else's", async () => {
    const { lesson, user } = await setupPlayableLesson();
    const stranger = await userFixture();

    const [otherSession, strangerSession] = await Promise.all([
      studySessionFixture({ userId: user.id }),
      studySessionFixture({ userId: stranger.id }),
    ]);

    await studySessionBlockFixture({ lessonId: lesson.id, sessionId: strangerSession.id });

    const withoutBlock = await start(lesson.id, otherSession.id);
    const runId = withoutBlock.status === "started" ? withoutBlock.run.runId : "";

    await db
      .update(tables.learningEvents)
      .set({ endedAt: new Date() })
      .where(eq(tables.learningEvents.id, runId));

    const withStrangerSession = await start(lesson.id, strangerSession.id);

    const runs = await db.query.learningEvents.findMany({
      orderBy: { startedAt: "asc" },
      where: { userId: user.id },
    });

    expect(runs).toHaveLength(2);

    for (const run of runs) {
      expect(run.contentIds).toMatchObject({ lessonId: lesson.id });
      expect(run.contentIds).not.toHaveProperty("studySessionId");
    }

    expect(
      withStrangerSession.status === "started" && withStrangerSession.run.hyperdrive,
    ).toStrictEqual({ knownStepIds: [], streak: 0 });
  });

  it("marks screens already answered right, since answering them again is a repeat", async () => {
    freezeClock();
    const { lesson, steps, user } = await setupPlayableLesson();
    const check = stepOfKind(steps, "check");
    const typed = stepOfKind(steps, "typedAnswer");
    const answeredAt = new Date(Date.now() - 1000);

    await Promise.all([
      attemptFixture({ answeredAt, stepId: check.id, userId: user.id }),
      attemptFixture({ answeredAt, isCorrect: false, stepId: typed.id, userId: user.id }),
    ]);

    const outcome = await start(lesson.id);

    expect(outcome.status === "started" && outcome.run.hyperdrive).toStrictEqual({
      knownStepIds: [check.id],
      streak: 0,
    });
  });

  it("asks a guest to sign up after their five lessons", async () => {
    const { lesson, user } = await setupPlayableLesson({ guest: true });
    const goal = await goalFixture({ timezone: "Europe/London", userId: user.id });
    await usageRecordsFixture({ count: 5, kind: "lessonStart", userId: user.id });

    const outcome = await start(lesson.id);

    expect(outcome).toMatchObject({
      limit: { resource: "lessonStart", tier: "guest" },
      status: "limitReached",
    });

    await expect(
      db.$count(tables.learningEvents, eq(tables.learningEvents.userId, user.id)),
    ).resolves.toBe(0);

    await expect(
      db.query.goals.findFirst({ where: { id: goal.id } }).then(foundRow),
    ).resolves.toMatchObject({ timezone: "Europe/London" });
  });

  it("plays the guest's own quick explanation without counting it as a lesson", async () => {
    const { lesson, user } = await setupPlayableLesson({ guest: true });
    const goal = await goalFixture({ kind: "explain", userId: user.id });
    const plan = await planFixture({ goalId: goal.id });

    await Promise.all([
      planItemFixture({ kind: "lesson", lessonId: lesson.id, planId: plan.id }),
      usageRecordsFixture({ count: 5, kind: "lessonStart", userId: user.id }),
    ]);

    await expect(start(lesson.id)).resolves.toMatchObject({ status: "started" });

    await expect(
      db.$count(
        tables.usageRecords,
        matching.usageRecords({ kind: "lessonStart", targetId: lesson.id }),
      ),
    ).resolves.toBe(0);
  });

  it("counts an explanation lesson from someone else's goal like any lesson", async () => {
    const [{ lesson, user }, owner] = await Promise.all([
      setupPlayableLesson({ guest: true }),
      userFixture(),
    ]);

    const goal = await goalFixture({ kind: "explain", userId: owner.id });
    const plan = await planFixture({ goalId: goal.id });

    await Promise.all([
      planItemFixture({ kind: "lesson", lessonId: lesson.id, planId: plan.id }),
      usageRecordsFixture({ count: 5, kind: "lessonStart", userId: user.id }),
    ]);

    await expect(start(lesson.id)).resolves.toMatchObject({ status: "limitReached" });
  });

  it("asks the learner to slow down when fair use spaces starts out", async () => {
    freezeClock();

    const { lesson, user } = await setupPlayableLesson();

    await Promise.all([
      db
        .insert(tables.subscriptions)
        .values({ plan: "plus", provider: "zoonk", referenceId: user.id, status: "active" }),
      usageRecordsFixture({ count: 200, kind: "lessonStart", userId: user.id }),
    ]);

    await expect(start(lesson.id)).resolves.toMatchObject({ status: "slowDown" });
  });

  it('sends "Lesson Started" once per run, with its goal and the learner\'s shared properties', async () => {
    const { lesson, user } = await setupPlayableLesson();
    const goal = await goalFixture({ userId: user.id });
    await learningProfileFixture({ activeGoalId: goal.id, userId: user.id });
    const flush = runDeferredWork();

    const first = await start(lesson.id);
    await start(lesson.id);
    await flush();

    expect(trackServerEvent).toHaveBeenCalledExactlyOnceWith({
      distinctId: user.id,
      name: "Lesson Started",
      person: { analyticsDisabled: false },
      properties: {
        goal_id: goal.id,
        lessonKind: "library",
        lesson_id: lesson.id,
        run_id: first.status === "started" && first.run.runId,
        stepCount: await db.$count(tables.steps, eq(tables.steps.lessonId, lesson.id)),
      },
      shared: expect.objectContaining({ goal_kind: "learn", is_guest: false }),
    });
  });

  it('sends "Guest Lesson Started" too when a guest opens a lesson', async () => {
    const { lesson } = await setupPlayableLesson({ guest: true });
    const flush = runDeferredWork();

    await start(lesson.id);
    await flush();

    expect(vi.mocked(trackServerEvent).mock.calls.map(([event]) => event.name)).toStrictEqual([
      "Lesson Started",
      "Guest Lesson Started",
    ]);

    expect(trackServerEvent).toHaveBeenCalledWith(
      expect.objectContaining({
        name: "Guest Lesson Started",
        properties: { lesson_id: lesson.id },
        shared: expect.objectContaining({ is_guest: true }),
      }),
    );
  });

  it("doesn't start a lesson without content, someone else's private lesson or a missing one", async () => {
    const [user, owner] = await Promise.all([userFixture(), userFixture()]);

    const [unwritten, privateLesson] = await Promise.all([
      libraryLessonFixture(),
      playableLessonFixture({ lesson: { ownerId: owner.id, visibility: "private" } }),
    ]);

    mockSession(user.id);

    await expect(start(unwritten.id)).resolves.toStrictEqual({ status: "notFound" });
    await expect(start(privateLesson.lesson.id)).resolves.toStrictEqual({ status: "notFound" });
    await expect(start(randomUUID())).resolves.toStrictEqual({ status: "notFound" });
    await expect(start("not-a-uuid")).resolves.toStrictEqual({ status: "notFound" });
  });
});
