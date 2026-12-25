import { randomUUID } from "node:crypto";
import { type Filter, asc, db, eq, foundRow, matching, tables } from "@zoonk/db";
import {
  activityContentFixtures,
  writtenPracticeFixtures,
} from "@zoonk/testing/fixtures/activity-contents";
import { builtPlanFixture } from "@zoonk/testing/fixtures/built-plan";
import { goalFixture, planFixture, planItemFixture } from "@zoonk/testing/fixtures/goals";
import { attemptFixture } from "@zoonk/testing/fixtures/learner";
import { learningProfileFixture } from "@zoonk/testing/fixtures/learning-profiles";
import { lessonSkillFixture } from "@zoonk/testing/fixtures/library-lessons";
import { libraryStepFixture } from "@zoonk/testing/fixtures/library-steps";
import { playableLessonFixture } from "@zoonk/testing/fixtures/playable-lessons";
import { playableStepContent } from "@zoonk/testing/fixtures/playable-step-contents";
import { skillFixture } from "@zoonk/testing/fixtures/skills";
import {
  studySessionBlockFixture,
  studySessionFixture,
} from "@zoonk/testing/fixtures/study-sessions";
import { userFixture } from "@zoonk/testing/fixtures/users";
import { MS_PER_DAY, toUTCMidnight } from "@zoonk/utils/date";
import { assert, describe, expect, it, vi } from "vitest";
import { runDeferredWork } from "../_test-utils/deferred-work";
import { freezeClock } from "../_test-utils/frozen-clock";
import { mockSession } from "../_test-utils/mock-session";
import { publishLessonVersion } from "../_test-utils/publish-lesson-version";
import { trackServerEvent } from "../analytics/server";
import { markPlanRevealed } from "../goals/mark-plan-revealed";
import { readSkillMistakeSignals } from "../learner/read-skill-mistake-signals";
import { validateWrittenActivity } from "../library/activities/validate-activity";
import { ensureSecondTake } from "../library/second-takes/ensure-second-take";
import { getSecondTakeIdentityKey } from "../library/second-takes/second-take-identity";
import { getLearningActivityTotals } from "../progress/get-learning-activity-totals";
import { startStudyBlock } from "../sessions/start-study-block";
import { lessonPlace } from "./_test-utils/lesson-place";
import { lessonRunFixture } from "./_test-utils/lesson-run-fixture";
import { setupPlayableLesson, stepOfKind } from "./_test-utils/playable-lesson-setup";
import { checkLessonStep } from "./check-lesson-step";
import { completeLibraryLesson } from "./complete-library-lesson";
import { type LessonStepAnswer } from "./contract";
import { getLessonVisit } from "./get-lesson-progress";
import { getPlayableLibraryLesson } from "./get-playable-library-lesson";
import { startLibraryLesson } from "./start-library-lesson";
import { updateLessonPlace } from "./update-lesson-place";

const TIME_ZONE = "UTC";

const MISSED_THEN_RIGHT = 2 + 10;
const BOTH_RIGHT = 2 + 4 + 10;
const REPLAYED_BOTH_RIGHT = 1 + 1;

const BOTH_RIGHT_IN_SESSION = 2 * 3 + 2 * 4 + 10;
const LESSON = ["hook", "explanation", "check", "typedAnswer", "summary"] as const;
const RIGHT_TYPED = "It shows where the electron is likely to be";

async function startRun(lessonId: string, studySessionId?: string): Promise<string> {
  const outcome = await startLibraryLesson({
    input: { studySessionId, timeZone: TIME_ZONE },
    lessonId,
  });

  if (outcome.status !== "started") {
    throw new Error(`Expected a started run, got ${outcome.status}`);
  }

  return outcome.run.runId;
}

const assignment = (i1: string) =>
  ({
    answer: { kind: "assignment", pairs: { i1, i2: "physical", i3: "chemical" } },
    kind: "activity",
  }) as const;

function answer({
  runId,
  stepId,
  value,
}: {
  runId: string;
  stepId: string;
  value: LessonStepAnswer;
}) {
  return checkLessonStep({
    input: { answer: value, durationMs: 5000, runId, timeZone: TIME_ZONE },
    stepId,
  });
}

const turn = (id: string, presses: string[]) => ({ id, presses, shown: false });

function complete({ lessonId, runId }: { lessonId: string; runId: string }) {
  return completeLibraryLesson({ input: { runId, timeZone: TIME_ZONE }, lessonId });
}

async function finishStaticLesson(lessonId: string) {
  const runId = await startRun(lessonId);

  await expect(complete({ lessonId, runId })).resolves.toMatchObject({ status: "completed" });
}

async function playLesson({ checkOption = "likely" }: { checkOption?: string } = {}) {
  const setup = await setupPlayableLesson({ steps: [...LESSON] });
  const runId = await startRun(setup.lesson.id);

  await answer({
    runId,
    stepId: stepOfKind(setup.steps, "check").id,
    value: { kind: "check", optionId: checkOption },
  });

  await answer({
    runId,
    stepId: stepOfKind(setup.steps, "typedAnswer").id,
    value: { kind: "typedAnswer", text: RIGHT_TYPED },
  });

  return { ...setup, runId };
}

describe(completeLibraryLesson, () => {
  it.each(["standalone", "session"])(
    "excludes an unattended %s opening from Statistics on finish and retry",
    async (origin) => {
      freezeClock();
      vi.setSystemTime(new Date("2026-11-08T12:00:00Z"));
      const { lesson, steps, user } = await setupPlayableLesson({ steps: [...LESSON] });
      const session = origin === "session" ? await studySessionFixture({ userId: user.id }) : null;

      if (session) {
        const block = await studySessionBlockFixture({
          kind: "learn",
          lessonId: lesson.id,
          sessionId: session.id,
        });

        await startStudyBlock({
          blockId: block.id,
          input: { timeZone: TIME_ZONE },
          sessionId: session.id,
        });
      }

      const runId = await startRun(lesson.id, session?.id);
      vi.setSystemTime(new Date("2026-11-08T12:25:00Z"));

      await answer({
        runId,
        stepId: stepOfKind(steps, "check").id,
        value: { kind: "check", optionId: "likely" },
      });

      await answer({
        runId,
        stepId: stepOfKind(steps, "typedAnswer").id,
        value: { kind: "typedAnswer", text: RIGHT_TYPED },
      });

      vi.setSystemTime(new Date("2026-11-08T12:27:00Z"));
      const finish = () => complete({ lessonId: lesson.id, runId });

      await expect(finish()).resolves.toMatchObject({
        completion: { seconds: 120 },
        status: "completed",
      });

      vi.setSystemTime(new Date("2026-11-08T12:45:00Z"));

      await expect(finish()).resolves.toMatchObject({
        completion: { seconds: 120 },
        status: "completed",
      });

      await expect(getLearningActivityTotals()).resolves.toMatchObject({
        totalLearningSeconds: 120,
        totalLessonCompletions: 1,
      });
    },
  );

  it("cuts off pre-teaching misses, then advances only on a replay or second take", async () => {
    freezeClock();
    const first = new Date("2026-11-20T12:00:00Z");
    vi.setSystemTime(first);

    const { lesson, skill, user } = await setupPlayableLesson({
      steps: ["explanation", "summary"],
    });

    await Promise.all(
      [2, 1].map((days) =>
        attemptFixture({
          answeredAt: new Date(first.getTime() - days * MS_PER_DAY),
          cause: "gap",
          evidence: "independent",
          isCorrect: false,
          skillId: skill.id,
          userId: user.id,
        }),
      ),
    );

    const signal = async () => {
      const signals = await readSkillMistakeSignals({
        now: new Date(),
        skillIds: [skill.id],
        userId: user.id,
      });

      return signals.get(skill.id);
    };

    const memory = () =>
      db.query.learnerSkills
        .findFirst({ where: { skillId: skill.id, userId: user.id } })
        .then(foundRow);

    await expect(signal()).resolves.toMatchObject({ stuck: true });

    await finishStaticLesson(lesson.id);

    await expect(memory()).resolves.toMatchObject({ helpedAt: first });

    await expect(signal()).resolves.toMatchObject({
      helpedAt: first,
      latestMiss: null,
      stage: "none",
      stuck: false,
    });

    const another = await playableLessonFixture({ steps: ["explanation", "summary"] });
    await lessonSkillFixture({ lessonId: another.lesson.id, skillId: skill.id });
    vi.setSystemTime(new Date(first.getTime() + MS_PER_DAY));
    await finishStaticLesson(another.lesson.id);

    await expect(memory()).resolves.toMatchObject({ helpedAt: first });
    await expect(signal()).resolves.toMatchObject({ helpedAt: first, stage: "none" });

    const replayedAt = new Date(first.getTime() + 2 * MS_PER_DAY);
    vi.setSystemTime(replayedAt);
    await finishStaticLesson(lesson.id);

    await expect(memory()).resolves.toMatchObject({ helpedAt: replayedAt });

    await expect(signal()).resolves.toMatchObject({
      helpedAt: replayedAt,
      latestMiss: null,
      replayedAt,
      stage: "none",
    });

    vi.setSystemTime(new Date(replayedAt.getTime() + MS_PER_DAY));

    await attemptFixture({
      answeredAt: new Date(),
      cause: "gap",
      evidence: "independent",
      isCorrect: false,
      skillId: skill.id,
      userId: user.id,
    });

    await expect(signal()).resolves.toMatchObject({ dueSecondTake: false, stage: "replay" });

    await db
      .update(tables.lessons)
      .set({ summary: { ideas: [{ text: "We can map where an electron is likely to be." }] } })
      .where(eq(tables.lessons.id, lesson.id));

    const lessonId = await ensureSecondTake({ skillId: skill.id, userId: user.id });

    if (!lessonId) {
      throw new Error("Expected a second take to write.");
    }

    const check = await libraryStepFixture({
      content: playableStepContent.check,
      kind: "check",
      lessonId,
      skillId: skill.id,
    });

    await db
      .update(tables.lessons)
      .set({ contentStatus: "completed" })
      .where(eq(tables.lessons.id, lessonId));

    const secondTakeAt = new Date(first.getTime() + 10 * MS_PER_DAY);
    vi.setSystemTime(new Date(secondTakeAt.getTime() - 60_000));
    const runId = await startRun(lessonId);
    await answer({ runId, stepId: check.id, value: { kind: "check", optionId: "likely" } });
    vi.setSystemTime(secondTakeAt);

    await expect(complete({ lessonId, runId })).resolves.toMatchObject({
      completion: { isFirstCompletion: true, seconds: expect.any(Number) },
      status: "completed",
    });

    await expect(
      db.query.attempts.findFirst({ where: { stepId: check.id, userId: user.id } }).then(foundRow),
    ).resolves.toMatchObject({ evidence: "guided" });

    await expect(
      db.query.learningEvents.findFirst({ where: { id: runId } }).then(foundRow),
    ).resolves.toMatchObject({ kind: "review" });

    const daily = foundRow(
      await db.query.dailyProgress.findFirst({
        where: { date: { eq: toUTCMidnight(secondTakeAt) }, userId: user.id },
      }),
    );

    expect(daily.lessonsCompleted).toBe(1);
    expect(daily.timeSpentSeconds).toBeGreaterThan(0);
    await expect(memory()).resolves.toMatchObject({ helpedAt: secondTakeAt });

    await expect(signal()).resolves.toMatchObject({
      helpedAt: secondTakeAt,
      replayedAt,
      secondTakeAt,
      stage: "secondTake",
    });
  });

  it("never uses a second take's review as a replay of the original lesson", async () => {
    freezeClock();
    const first = new Date("2026-11-20T12:00:00Z");
    vi.setSystemTime(first);

    const { lesson, skill, user } = await setupPlayableLesson({
      steps: ["explanation", "summary"],
    });

    await finishStaticLesson(lesson.id);

    const secondTake = await playableLessonFixture({
      lesson: { identityKey: getSecondTakeIdentityKey({ ownerId: null, skillId: skill.id }) },
      steps: ["explanation", "summary"],
    });

    await lessonSkillFixture({ lessonId: secondTake.lesson.id, skillId: skill.id });

    const signal = async () => {
      const signals = await readSkillMistakeSignals({
        now: new Date(),
        skillIds: [skill.id],
        userId: user.id,
      });

      return signals.get(skill.id);
    };

    await expect(signal()).resolves.toMatchObject({
      replayedAt: null,
      secondTakeAt: null,
      stage: "none",
    });

    const secondTakeAt = new Date(first.getTime() + MS_PER_DAY);
    vi.setSystemTime(secondTakeAt);

    const runId = await startRun(secondTake.lesson.id);

    await expect(complete({ lessonId: secondTake.lesson.id, runId })).resolves.toMatchObject({
      status: "completed",
    });

    await expect(
      db.query.learningEvents.findFirst({ where: { id: runId } }).then(foundRow),
    ).resolves.toMatchObject({ endedAt: secondTakeAt, kind: "review" });

    await expect(signal()).resolves.toMatchObject({
      helpedAt: secondTakeAt,
      replayedAt: null,
      secondTakeAt,
      stage: "secondTake",
    });
  });

  it("records an independent lesson check only on the first answer to a previously taught skill", async () => {
    const prior = await skillFixture();

    const setup = await setupPlayableLesson({
      steps: [{ kind: "check", skillId: prior.id }, "summary"],
    });

    const check = stepOfKind(setup.steps, "check");

    await db
      .insert(tables.learnerSkills)
      .values({
        helpedAt: new Date(Date.now() - MS_PER_DAY),
        skillId: prior.id,
        userId: setup.user.id,
      });

    const runId = await startRun(setup.lesson.id);

    await expect(
      answer({ runId, stepId: check.id, value: { kind: "check", optionId: "path" } }),
    ).resolves.toMatchObject({ result: { isCorrect: false }, status: "checked" });

    await expect(
      answer({ runId, stepId: check.id, value: { kind: "check", optionId: "likely" } }),
    ).resolves.toMatchObject({ result: { isCorrect: true }, status: "checked" });

    await expect(complete({ lessonId: setup.lesson.id, runId })).resolves.toMatchObject({
      status: "completed",
    });

    const replay = await startRun(setup.lesson.id);

    await expect(
      answer({ runId: replay, stepId: check.id, value: { kind: "check", optionId: "likely" } }),
    ).resolves.toMatchObject({ result: { isCorrect: true }, status: "checked" });

    const attempts = await db.query.attempts.findMany({
      columns: { evidence: true },
      orderBy: (row) => [asc(row.answeredAt), asc(row.id)],
      where: { stepId: check.id, userId: setup.user.id },
    });

    expect(attempts.map(({ evidence }) => evidence)).toStrictEqual([
      "independent",
      "guided",
      "guided",
    ]);
  });

  it("remembers the lesson-end placement offer until the learner dismisses it", async () => {
    const { lesson, steps, user } = await setupPlayableLesson({ steps: ["check", "summary"] });

    const goal = await goalFixture({
      livingPlanWindow: {
        closed: { at: "2026-11-19T00:00:00.000Z", missedSkillIds: [], result: "easy", streak: 1 },
        correct: 19,
        missedSkillIds: [],
        total: 19,
      },
      userId: user.id,
    });

    await planFixture({ goalId: goal.id, items: [{ kind: "lesson", lessonId: lesson.id }] });
    const runId = await startRun(lesson.id);

    await answer({
      runId,
      stepId: stepOfKind(steps, "check").id,
      value: { kind: "check", optionId: "likely" },
    });

    await expect(db.query.goals.findFirst({ where: { id: goal.id } })).resolves.toMatchObject({
      livingPlanWindow: { closed: { result: "easy", streak: 2 }, total: 0 },
    });

    await expect(
      db.query.learningEvents.findFirst({ where: { id: runId } }),
    ).resolves.toMatchObject({
      contentIds: { placementOffer: { goalId: goal.id, kind: "quick" } },
    });

    const finish = (dismissPlacementOffer?: true) =>
      completeLibraryLesson({
        input: { dismissPlacementOffer, runId, timeZone: TIME_ZONE },
        lessonId: lesson.id,
      });

    const offered = await finish();
    const dismissed = await finish(true);
    const repeated = await finish();

    expect(offered).toMatchObject({
      completion: { placementOffer: { goalId: goal.id, kind: "quick" } },
      status: "completed",
    });

    expect(dismissed).toMatchObject({ status: "completed" });
    expect(repeated).toStrictEqual(dismissed);
    expect(dismissed.status === "completed" && dismissed.completion.placementOffer).toBeUndefined();
  });

  it("finishes a language lesson with writing skipped only in this sitting, without wrong answers", async () => {
    const setup = await setupPlayableLesson({
      steps: ["explanation", "typedAnswer", "typedAnswer", "summary"],
    });

    await db
      .update(tables.lessons)
      .set({ targetLanguage: "en" })
      .where(eq(tables.lessons.id, setup.lesson.id));

    const runId = await startRun(setup.lesson.id);

    const skippedWritingStepIds = setup.steps
      .filter((step) => step.kind === "typedAnswer")
      .map((step) => step.id);

    const input = { runId, skippedWritingStepIds, timeZone: TIME_ZONE };

    await expect(
      completeLibraryLesson({ input, lessonId: setup.lesson.id }),
    ).resolves.toMatchObject({
      completion: { correctCount: 0, incorrectCount: 0 },
      status: "completed",
    });

    await expect(
      db.$count(tables.attempts, eq(tables.attempts.userId, setup.user.id)),
    ).resolves.toBe(0);

    await expect(
      db.$count(tables.mistakes, eq(tables.mistakes.userId, setup.user.id)),
    ).resolves.toBe(0);

    const nextRunId = await startRun(setup.lesson.id);

    await expect(complete({ lessonId: setup.lesson.id, runId: nextRunId })).resolves.toStrictEqual({
      status: "invalid",
    });
  });

  it.each([null, "en"])(
    "finishes skipped writing from the opened version when no answer preceded a lesson rewrite (target: %s)",
    async (targetLanguage) => {
      const setup = await setupPlayableLesson({ steps: ["typedAnswer", "typedAnswer", "summary"] });

      await db
        .update(tables.lessons)
        .set({ targetLanguage })
        .where(eq(tables.lessons.id, setup.lesson.id));

      const runId = await startRun(setup.lesson.id);

      await publishLessonVersion({
        language: setup.lesson.language,
        lessonId: setup.lesson.id,
        replaces: 1,
        screens: setup.steps.map((step) => ({
          content: step.content as object,
          kind: step.kind,
          mathItem: null,
          provenance: {
            generatedAt: new Date(),
            model: "fix",
            promptVersion: "fix",
            runId: "fix",
            sources: [],
          },
          skillId: step.skillId,
        })),
        summary: { ideas: [{ text: "A fixed idea." }], shape: "hub" },
      });

      await expect(
        completeLibraryLesson({
          input: {
            runId,
            skippedWritingStepIds: setup.steps
              .filter((step) => step.kind === "typedAnswer")
              .map((step) => step.id),
            timeZone: TIME_ZONE,
          },
          lessonId: setup.lesson.id,
        }),
      ).resolves.toMatchObject({
        completion: { correctCount: 0, incorrectCount: 0 },
        status: "completed",
      });

      await expect(complete({ lessonId: setup.lesson.id, runId })).resolves.toMatchObject({
        completion: { correctCount: 0, incorrectCount: 0 },
        status: "completed",
      });
    },
  );

  it("sends a learner who started with their goal's first lesson to see the plan, until they have", async () => {
    const { lesson, runId, user } = await playLesson();

    const goal = await goalFixture({
      displayName: "Bird songs",
      openingLessonId: lesson.id,
      planRevealedAt: null,
      userId: user.id,
    });

    await expect(complete({ lessonId: lesson.id, runId })).resolves.toMatchObject({
      completion: { planReveal: { goalId: goal.id, goalTitle: "Bird songs", planReady: false } },
      status: "completed",
    });

    await db
      .update(tables.learningEvents)
      .set({ goalId: goal.id })
      .where(eq(tables.learningEvents.id, runId));

    const newer = await goalFixture({ openingLessonId: lesson.id, userId: user.id });

    await expect(complete({ lessonId: lesson.id, runId })).resolves.toMatchObject({
      completion: { planReveal: { goalId: goal.id } },
      status: "completed",
    });

    await Promise.all([
      builtPlanFixture({ goalId: goal.id }),
      builtPlanFixture({ goalId: newer.id }),
    ]);

    await Promise.all([markPlanRevealed(goal.id), markPlanRevealed(newer.id)]);

    await expect(complete({ lessonId: lesson.id, runId })).resolves.toMatchObject({
      completion: { planReveal: null },
      status: "completed",
    });
  });

  it("says how many questions lesson 1 came before when they were put off", async () => {
    const { lesson, user } = await setupPlayableLesson({
      steps: ["hook", "explanation", "summary"],
    });

    const goal = await goalFixture({
      details: { answered: [] },
      openingLessonId: lesson.id,
      planRevealedAt: null,
      questionsLaterAt: new Date(),
      userId: user.id,
    });

    await learningProfileFixture({ activeGoalId: goal.id, userId: user.id });
    const runId = await startRun(lesson.id);

    await expect(complete({ lessonId: lesson.id, runId })).resolves.toMatchObject({
      completion: { planReveal: { planQuestions: 1, questionsLater: true, testMinutes: null } },
      status: "completed",
    });
  });

  it("sends See plan to the goal whose setup resumed the shared lesson 1, not the one that began it", async () => {
    const { lesson, user } = await setupPlayableLesson({
      steps: ["hook", "explanation", "summary"],
    });

    const opens = { openingLessonId: lesson.id, planRevealedAt: null, userId: user.id };
    const first = await goalFixture({ ...opens, displayName: "First" });

    await learningProfileFixture({ activeGoalId: first.id, userId: user.id });
    const begun = await startRun(lesson.id);

    const second = await goalFixture({ ...opens, displayName: "Second" });
    await learningProfileFixture({ activeGoalId: second.id, userId: user.id });

    await expect(startRun(lesson.id)).resolves.toBe(begun);

    await expect(complete({ lessonId: lesson.id, runId: begun })).resolves.toMatchObject({
      completion: { planReveal: { goalId: second.id, goalTitle: "Second" } },
      status: "completed",
    });
  });

  it("keeps the first verdict and saves a fixed mistake once for the lesson story", async () => {
    const { lesson, runId, steps } = await playLesson({ checkOption: "path" });
    const stepId = stepOfKind(steps, "check").id;

    await answer({ runId, stepId, value: { kind: "check", optionId: "likely" } });

    const finish = () => complete({ lessonId: lesson.id, runId });
    const expected = { completion: { correctCount: 1, incorrectCount: 1 }, status: "completed" };

    await expect(finish()).resolves.toMatchObject(expected);
    await expect(finish()).resolves.toMatchObject(expected);

    const run = foundRow(await db.query.learningEvents.findFirst({ where: { id: runId } }));

    expect(run.contentIds).toMatchObject({
      storyFacts: {
        opening: {
          brainPower: run.brainPower,
          correct: 1,
          mistakesFixed: 1,
          taskKind: "learn",
          total: 2,
        },
      },
    });
  });

  it("leaves a practice played in turns out of the story's count and keeps it in the score", async () => {
    const practice = validateWrittenActivity(writtenPracticeFixtures.plants);
    assert(practice.ok);

    const { lesson, steps } = await setupPlayableLesson({
      steps: ["check", { content: practice.content, kind: "activity" }],
    });

    const runId = await startRun(lesson.id);

    await answer({
      runId,
      stepId: stepOfKind(steps, "check").id,
      value: { kind: "check", optionId: "likely" },
    });

    await answer({
      runId,
      stepId: stepOfKind(steps, "activity").id,
      value: {
        answer: {
          kind: "turns",
          turns: [
            turn("case:basil", ["wait", "water"]),
            turn("case:fern", ["water", "wait"]),
            turn("case:ivy", ["water"]),
            turn("case:lily", ["wait"]),
          ],
        },
        kind: "activity",
      },
    });

    await complete({ lessonId: lesson.id, runId });

    const run = await db.query.learningEvents.findFirst({ where: { id: runId } }).then(foundRow);

    expect(run).toMatchObject({
      contentIds: { storyFacts: { opening: { correct: 1, total: 1 } } },
      correctAnswers: 1,
      incorrectAnswers: 1,
    });
  });

  it("closes the run and adds Brain Power, Energy and the day's first completion", async () => {
    const { lesson, runId, user } = await playLesson({ checkOption: "path" });

    const outcome = await complete({ lessonId: lesson.id, runId });

    expect(outcome).toMatchObject({
      completion: {
        brainPower: MISSED_THEN_RIGHT,
        correctCount: 1,
        incorrectCount: 1,
        isFirstCompletion: true,
        planReveal: null,
        studyBlock: null,
        totalBrainPower: MISSED_THEN_RIGHT,
      },
      status: "completed",
    });

    const [run, day] = await Promise.all([
      db.query.learningEvents.findFirst({ where: { id: runId } }).then(foundRow),
      db.query.dailyProgress.findFirst({ where: { userId: user.id } }).then(foundRow),
    ]);

    expect(run).toMatchObject({
      brainPower: MISSED_THEN_RIGHT,
      correctAnswers: 1,
      endedAt: expect.any(Date),
      incorrectAnswers: 1,
      kind: "lesson",
    });

    expect(day).toMatchObject({
      brainPowerEarned: MISSED_THEN_RIGHT,
      correctAnswers: 1,
      incorrectAnswers: 1,
      lessonsCompleted: 1,
    });
  });

  it("continues the session's Hyperdrive when the lesson is one of its blocks", async () => {
    const setup = await setupPlayableLesson({ steps: [...LESSON] });
    const earlier = await playableLessonFixture({ steps: ["check", "typedAnswer"] });
    const session = await studySessionFixture({ userId: setup.user.id });
    await studySessionBlockFixture({ lessonId: setup.lesson.id, sessionId: session.id });

    await Promise.all(
      earlier.steps.map((step, index) =>
        attemptFixture({
          answeredAt: new Date(Date.now() - (10 - index) * 1000),
          stepId: step.id,
          studySessionId: session.id,
          userId: setup.user.id,
        }),
      ),
    );

    const runId = await startRun(setup.lesson.id, session.id);

    await answer({
      runId,
      stepId: stepOfKind(setup.steps, "check").id,
      value: { kind: "check", optionId: "likely" },
    });

    await answer({
      runId,
      stepId: stepOfKind(setup.steps, "typedAnswer").id,
      value: { kind: "typedAnswer", text: RIGHT_TYPED },
    });

    const outcome = await complete({ lessonId: setup.lesson.id, runId });

    expect(outcome).toMatchObject({
      completion: { brainPower: BOTH_RIGHT_IN_SESSION },
      status: "completed",
    });
  });

  it("finishes a lesson left unfinished yesterday, counting both sittings, Hyperdrive in each", async () => {
    const setup = await setupPlayableLesson({ steps: [...LESSON] });
    const leftAt = new Date(Date.now() - MS_PER_DAY);

    await lessonRunFixture({ lessonId: setup.lesson.id, startedAt: leftAt, userId: setup.user.id });

    await attemptFixture({
      answeredAt: new Date(leftAt.getTime() + 1000),
      stepId: stepOfKind(setup.steps, "check").id,
      userId: setup.user.id,
    });

    const runId = await startRun(setup.lesson.id);

    await answer({
      runId,
      stepId: stepOfKind(setup.steps, "typedAnswer").id,
      value: { kind: "typedAnswer", text: RIGHT_TYPED },
    });

    await expect(complete({ lessonId: setup.lesson.id, runId })).resolves.toMatchObject({
      completion: { brainPower: 2 + 2 + 10, correctCount: 2, incorrectCount: 0 },
      status: "completed",
    });
  });

  it('accepts "I know this" in a later sitting after three misses on a check', async () => {
    const setup = await setupPlayableLesson({ steps: [...LESSON] });
    const stepId = stepOfKind(setup.steps, "check").id;
    const first = await lessonRunFixture({ lessonId: setup.lesson.id, userId: setup.user.id });

    await answer({ runId: first.id, stepId, value: { kind: "check", optionId: "size" } });
    await answer({ runId: first.id, stepId, value: { kind: "check", optionId: "path" } });
    await answer({ runId: first.id, stepId, value: { kind: "check", optionId: "size" } });

    const second = await lessonRunFixture({ lessonId: setup.lesson.id, userId: setup.user.id });
    await answer({ runId: second.id, stepId, value: { kind: "check", optionId: "likely" } });

    await expect(complete({ lessonId: setup.lesson.id, runId: second.id })).resolves.toMatchObject({
      status: "completed",
    });
  });

  it("returns the same result when the completion is repeated, counting it once", async () => {
    const { lesson, runId, user } = await playLesson();

    const [first, second] = await Promise.all([
      complete({ lessonId: lesson.id, runId }),
      complete({ lessonId: lesson.id, runId }),
    ]);

    const third = await complete({ lessonId: lesson.id, runId });

    expect(first).toStrictEqual(second);
    expect(third).toStrictEqual(first);

    const [progress, day] = await Promise.all([
      db.query.userProgress.findFirst({ where: { userId: user.id } }).then(foundRow),
      db.query.dailyProgress.findFirst({ where: { userId: user.id } }).then(foundRow),
    ]);

    expect(Number(progress.totalBrainPower)).toBe(BOTH_RIGHT);
    expect(day.lessonsCompleted).toBe(1);
  });

  it("records a replay as a review that still adds a lesson to the day", async () => {
    const { lesson, runId, steps, user } = await playLesson();
    await complete({ lessonId: lesson.id, runId });

    const replayRunId = await startRun(lesson.id);

    await Promise.all(
      [
        { answer: { kind: "check", optionId: "likely" } as const, kind: "check" },
        { answer: { kind: "typedAnswer", text: RIGHT_TYPED } as const, kind: "typedAnswer" },
      ].map((item) =>
        answer({ runId: replayRunId, stepId: stepOfKind(steps, item.kind).id, value: item.answer }),
      ),
    );

    const replay = await complete({ lessonId: lesson.id, runId: replayRunId });

    expect(replay).toMatchObject({
      completion: { isFirstCompletion: false, totalBrainPower: BOTH_RIGHT + REPLAYED_BOTH_RIGHT },
    });

    const [run, day] = await Promise.all([
      db.query.learningEvents.findFirst({ where: { id: replayRunId } }).then(foundRow),
      db.query.dailyProgress.findFirst({ where: { userId: user.id } }).then(foundRow),
    ]);

    expect(run.kind).toBe("review");
    expect(day.lessonsCompleted).toBe(2);
  });

  it('sends "Lesson Completed" once per closed run, telling a first finish from a replay', async () => {
    const flush = runDeferredWork();
    const { lesson, runId, steps } = await playLesson({ checkOption: "path" });

    await Promise.all([
      complete({ lessonId: lesson.id, runId }),
      complete({ lessonId: lesson.id, runId }),
    ]);

    const replayRunId = await startRun(lesson.id);

    await answer({
      runId: replayRunId,
      stepId: stepOfKind(steps, "check").id,
      value: { kind: "check", optionId: "likely" },
    });

    await answer({
      runId: replayRunId,
      stepId: stepOfKind(steps, "typedAnswer").id,
      value: { kind: "typedAnswer", text: RIGHT_TYPED },
    });

    await complete({ lessonId: lesson.id, runId: replayRunId });
    await flush();

    const completions = vi
      .mocked(trackServerEvent)
      .mock.calls.flatMap(([event]) =>
        event.name === "Lesson Completed" ? [event.properties] : [],
      );

    expect(completions).toStrictEqual([
      expect.objectContaining({
        correct: 1,
        first_completion: true,
        lessonKind: "library",
        lesson_id: lesson.id,
        questions: 2,
        run_id: runId,
      }),
      expect.objectContaining({
        correct: 2,
        first_completion: false,
        lesson_id: lesson.id,
        questions: 2,
        run_id: replayRunId,
      }),
    ]);
  });

  it("finishes an exploration with no graded questions or attempts", async () => {
    const { lesson, steps } = await setupPlayableLesson({
      steps: [{ content: activityContentFixtures.sheet, kind: "activity" }],
    });

    const runId = await startRun(lesson.id);
    const stepId = stepOfKind(steps, "activity").id;

    await answer({
      runId,
      stepId,
      value: {
        answer: {
          inputs: [
            { name: "leisure", value: 0 },
            { name: "savings", value: 300 },
          ],
          kind: "inputs",
        },
        kind: "activity",
      },
    });

    await expect(complete({ lessonId: lesson.id, runId })).resolves.toMatchObject({
      completion: { correctCount: 0, incorrectCount: 0 },
      status: "completed",
    });
  });

  it("reopens the latest practice work without changing the miss, recall or credit", async () => {
    const content = {
      ...activityContentFixtures.categorize,
      practice: activityContentFixtures.sheet.practice,
    };

    const { lesson, steps, user } = await setupPlayableLesson({
      steps: [{ content, kind: "activity" }],
    });

    const lessonId = lesson.id;
    const runId = await startRun(lessonId);
    const stepId = stepOfKind(steps, "activity").id;
    const where = { userId: user.id } satisfies Filter<"attempts">;

    const evidence = () =>
      Promise.all([
        db.query.attempts.findMany({ where }),
        db.query.mistakes.findMany({ where }),
        db.query.learnerSkills.findMany({ where }),
      ]);

    const retry = {
      input: {
        answer: assignment("chemical"),
        attemptId: randomUUID(),
        durationMs: 1000,
        retryRound: 0,
        runId,
        timeZone: TIME_ZONE,
      },
      stepId,
    };

    await expect(checkLessonStep(retry)).resolves.toStrictEqual({ status: "invalid" });

    await answer({ runId, stepId, value: assignment("physical") });

    await expect(
      checkLessonStep({ ...retry, input: { ...retry.input, retryRound: 1 } }),
    ).resolves.toStrictEqual({ status: "invalid" });

    const before = await evidence();

    expect(before.map((rows) => rows.length)).toStrictEqual([1, 1, 1]);

    await expect(checkLessonStep(retry)).resolves.toMatchObject({
      result: { isCorrect: true, savedMistake: false },
    });

    await checkLessonStep(retry);

    await expect(getLessonVisit({ lessonId })).resolves.toMatchObject({
      resume: [
        {
          answer: retry.input.answer,
          isCorrect: false,
          result: { isCorrect: true, savedMistake: false },
        },
      ],
    });

    await expect(evidence()).resolves.toStrictEqual(before);

    await expect(complete({ lessonId, runId })).resolves.toMatchObject({
      completion: { correctCount: 0, incorrectCount: 1 },
    });
  });

  it("saves only completed allocations, replays their readings and gives no credit from a different skill", async () => {
    const skill = await skillFixture();

    const { user, lesson, steps } = await setupPlayableLesson({
      steps: [
        { content: activityContentFixtures.sheet, kind: "activity", skillId: skill.id },
        "check",
      ],
    });

    const goal = await goalFixture({ timezone: TIME_ZONE, userId: user.id });
    await planFixture({ goalId: goal.id, items: [{ lessonId: lesson.id, skillId: skill.id }] });
    const runId = await startRun(lesson.id);
    const stepId = stepOfKind(steps, "activity").id;

    const submit = (leisure: number, savings: number, retryRound?: number) =>
      checkLessonStep({
        input: {
          answer: {
            answer: {
              inputs: [
                { name: "leisure", value: leisure },
                { name: "savings", value: savings },
              ],
              kind: "inputs",
            },
            kind: "activity",
          },
          durationMs: 1200,
          retryRound,
          runId,
          timeZone: TIME_ZONE,
        },
        stepId,
      });

    await expect(submit(50, 100)).resolves.toStrictEqual({ status: "invalid" });
    await expect(submit(200, 200)).resolves.toStrictEqual({ status: "invalid" });
    await expect(submit(175, 125)).resolves.toStrictEqual({ status: "invalid" });

    await expect(complete({ lessonId: lesson.id, runId })).resolves.toMatchObject({
      status: "invalid",
    });

    const result = {
      checked: false,
      feedback: activityContentFixtures.sheet.check.explanation,
      readings: { derived: [{ value: 1200 }], remainder: 0, total: 2400 },
      savedMistake: false,
      score: null,
    };

    await expect(submit(100, 200)).resolves.toMatchObject({ result, status: "checked" });

    await submit(300, 0);

    await expect(
      startLibraryLesson({ input: { runId, timeZone: TIME_ZONE }, lessonId: lesson.id }),
    ).resolves.toMatchObject({ run: { answers: [{ result, stepId }] } });

    await expect(submit(300, 0, 0)).resolves.toMatchObject({ status: "checked" });
    await expect(submit(300, 50, 0)).resolves.toStrictEqual({ status: "invalid" });

    await expect(getLessonVisit({ lessonId: lesson.id })).resolves.toMatchObject({
      resume: [
        {
          counted: false,
          result: { checked: false, readings: { derived: [{ value: 0 }] } },
          stepId,
        },
      ],
    });

    await expect(
      db.$count(tables.attempts, matching.attempts({ stepId, userId: user.id })),
    ).resolves.toBe(0);

    await answer({
      runId,
      stepId: stepOfKind(steps, "check").id,
      value: { kind: "check", optionId: "likely" },
    });

    await expect(complete({ lessonId: lesson.id, runId })).resolves.toMatchObject({
      completion: { correctCount: 1, incorrectCount: 0 },
      status: "completed",
    });

    await expect(
      db.query.learnerSkills.findFirst({ where: { skillId: skill.id, userId: user.id } }),
    ).resolves.toBeUndefined();
  });

  it.each(["formulaModel", "sqlPlayground", "codeRunner"] as const)(
    "finishes a revealed %s practice without a grade or subsequent credit",
    async (template) => {
      const content = {
        ...activityContentFixtures[template],
        practice: activityContentFixtures.sheet.practice,
      };

      const { lesson, steps, user } = await setupPlayableLesson({
        steps: [{ content, kind: "activity" }],
      });

      const runId = await startRun(lesson.id);
      const stepId = stepOfKind(steps, "activity").id;
      const value = { answer: { kind: "revealed" }, kind: "activity" } as const;

      await expect(answer({ runId, stepId, value })).resolves.toMatchObject({
        result: {
          checked: false,
          ...("solution" in content.fields
            ? { correctAnswer: content.fields.solution, expected: { kind: "interaction" } }
            : { expected: { inputs: [{ name: "rate", value: 7 }], kind: "numeric" } }),
          savedMistake: false,
          score: null,
        },
        status: "checked",
      });

      const solution = {
        answer: { inputs: [{ name: "rate", value: 7 }], kind: "inputs" as const },
        kind: "activity" as const,
      };

      if (template === "formulaModel") {
        await answer({ runId, stepId, value: solution });

        await checkLessonStep({
          input: { answer: solution, durationMs: 1000, retryRound: 0, runId, timeZone: TIME_ZONE },
          stepId,
        });
      }

      const shown =
        template === "formulaModel"
          ? { answer: solution, counted: false, result: { checked: true, isCorrect: true } }
          : { answer: value, result: { checked: false } };

      await expect(getLessonVisit({ lessonId: lesson.id })).resolves.toMatchObject({
        resume: [shown],
      });

      await expect(complete({ lessonId: lesson.id, runId })).resolves.toMatchObject({
        completion: { correctCount: 0, incorrectCount: 0 },
        status: "completed",
      });

      await expect(
        db.$count(tables.attempts, matching.attempts({ stepId, userId: user.id })),
      ).resolves.toBe(0);
    },
  );

  it("never reviews a quick explanation's plan skill, since nothing reviews it", async () => {
    const setup = await setupPlayableLesson({ steps: ["explanation", "check"] });

    const [goal, planSkill] = await Promise.all([
      goalFixture({ kind: "explain", userId: setup.user.id }),
      skillFixture(),
    ]);

    await planFixture({
      goalId: goal.id,
      items: [{ lessonId: setup.lesson.id, skillId: planSkill.id }],
    });

    const runId = await startRun(setup.lesson.id);

    await answer({
      runId,
      stepId: stepOfKind(setup.steps, "check").id,
      value: { kind: "check", optionId: "likely" },
    });

    await expect(complete({ lessonId: setup.lesson.id, runId })).resolves.toMatchObject({
      status: "completed",
    });

    await expect(
      db.query.learnerSkills.findFirst({ where: { skillId: planSkill.id, userId: setup.user.id } }),
    ).resolves.toBeUndefined();
  });

  it("reviews the plan's skill its lesson is held for once, from every screen", async () => {
    freezeClock();

    const setup = await setupPlayableLesson({
      steps: Array.from({ length: 8 }, () => "check" as const),
    });

    const [goal, planSkill] = await Promise.all([
      goalFixture({ timezone: TIME_ZONE, userId: setup.user.id }),
      skillFixture(),
    ]);

    await planFixture({
      goalId: goal.id,
      items: [{ lessonId: setup.lesson.id, skillId: planSkill.id }],
    });

    const runId = await startRun(setup.lesson.id);

    for (const step of setup.steps) {
      // oxlint-disable-next-line no-await-in-loop -- the learner answers one screen after another
      await answer({ runId, stepId: step.id, value: { kind: "check", optionId: "likely" } });
    }

    await expect(complete({ lessonId: setup.lesson.id, runId })).resolves.toMatchObject({
      status: "completed",
    });

    const [planMemory, ownMemory] = await Promise.all([
      db.query.learnerSkills
        .findFirst({ where: { skillId: planSkill.id, userId: setup.user.id } })
        .then(foundRow),
      db.query.learnerSkills
        .findFirst({ where: { skillId: setup.skill.id, userId: setup.user.id } })
        .then(foundRow),
    ]);

    expect(ownMemory.reps).toBe(8);
    expect(planMemory.reps).toBe(1);
    expect(planMemory.due).toStrictEqual(expect.any(Date));
  });

  it("never reviews a plan's skill again when the lesson's screens train it themselves", async () => {
    const setup = await setupPlayableLesson({ steps: ["check", "check"] });
    const goal = await goalFixture({ timezone: TIME_ZONE, userId: setup.user.id });
    const plan = await planFixture({ goalId: goal.id });

    await planItemFixture({
      kind: "lesson",
      lessonId: setup.lesson.id,
      planId: plan.id,
      skillId: setup.skill.id,
    });

    const runId = await startRun(setup.lesson.id);

    for (const step of setup.steps) {
      // oxlint-disable-next-line no-await-in-loop -- the learner answers one screen after another
      await answer({ runId, stepId: step.id, value: { kind: "check", optionId: "likely" } });
    }

    await complete({ lessonId: setup.lesson.id, runId });

    await expect(
      db.query.learnerSkills.findFirst({
        where: { skillId: setup.skill.id, userId: setup.user.id },
      }),
    ).resolves.toMatchObject({ reps: 2 });
  });

  it("counts a lesson the plan set aside as studied once the learner finishes it outside Today", async () => {
    const setup = await setupPlayableLesson({ steps: ["explanation"] });
    const goal = await goalFixture({ timezone: TIME_ZONE, userId: setup.user.id });
    const plan = await planFixture({ goalId: goal.id });

    const setAside = await planItemFixture({
      kind: "lesson",
      lessonId: setup.lesson.id,
      planId: plan.id,
      skillId: setup.skill.id,
      status: "skipped",
    });

    await finishStaticLesson(setup.lesson.id);

    await expect(
      db.query.planItems.findFirst({ where: { id: setAside.id } }).then(foundRow),
    ).resolves.toMatchObject({ completedAt: expect.any(Date), status: "done" });
  });

  it.each([
    { asks: true, status: "active" },
    { asks: false, status: "paused" },
  ] as const)(
    "asks for a $status goal's next lessons when its lesson 1 ends on its own: $asks",
    async ({ asks, status }) => {
      const setup = await setupPlayableLesson({ steps: ["explanation"] });

      const goal = await goalFixture({
        openingLessonId: setup.lesson.id,
        status,
        timezone: TIME_ZONE,
        userId: setup.user.id,
      });

      const plan = await planFixture({
        goalId: goal.id,
        items: [{ lessonId: setup.lesson.id, skillId: setup.skill.id }],
      });

      await finishStaticLesson(setup.lesson.id);

      const [asked, owed] = await Promise.all([
        db.query.plans
          .findFirst({ columns: { lessonsAskedAt: true }, where: { id: plan.id } })
          .then(foundRow),
        db.query.followUps.findMany({
          columns: { input: true },
          where: { kind: "prepareGoalLessons", userId: setup.user.id },
        }),
      ]);

      expect(asked.lessonsAskedAt !== null).toBe(asks);

      expect(owed).toStrictEqual(
        asks
          ? [{ input: { goalId: goal.id, lessonsAskedAt: asked.lessonsAskedAt?.getTime() } }]
          : [],
      );
    },
  );

  it.each(["active", "paused"] as const)(
    "finishes a quick explanation with its lesson and moves the tabs to the %s plan",
    async (status) => {
      const setup = await setupPlayableLesson({ steps: ["explanation", "check"] });
      const other = await userFixture();

      const [explanation, study, othersExplanation] = await Promise.all([
        goalFixture({ kind: "explain", userId: setup.user.id }),
        goalFixture({ kind: "learn", status, userId: setup.user.id }),
        goalFixture({ kind: "explain", userId: other.id }),
      ]);

      const items = [{ lessonId: setup.lesson.id, skillId: setup.skill.id }];

      await Promise.all([
        planFixture({ goalId: explanation.id, items }),
        planFixture({ goalId: othersExplanation.id, items }),
        learningProfileFixture({ activeGoalId: explanation.id, userId: setup.user.id }),
      ]);

      const runId = await startRun(setup.lesson.id);

      await answer({
        runId,
        stepId: stepOfKind(setup.steps, "check").id,
        value: { kind: "check", optionId: "likely" },
      });

      await expect(complete({ lessonId: setup.lesson.id, runId })).resolves.toMatchObject({
        status: "completed",
      });

      const [goals, profile] = await Promise.all([
        db.query.goals.findMany({
          columns: { id: true, status: true },
          where: { id: { in: [explanation.id, study.id, othersExplanation.id] } },
        }),
        db.query.userLearningProfiles
          .findFirst({ where: { userId: setup.user.id } })
          .then(foundRow),
      ]);

      expect(goals).toStrictEqual(
        expect.arrayContaining([
          { id: explanation.id, status: "completed" },
          { id: study.id, status },
          { id: othersExplanation.id, status: "active" },
        ]),
      );

      expect(profile.activeGoalId).toBe(study.id);
    },
  );

  it("finishes the version the learner opened when a check publishes a fix mid-lesson, and the next open gets the fix", async () => {
    const setup = await setupPlayableLesson({ steps: [...LESSON] });
    const runId = await startRun(setup.lesson.id);

    await answer({
      runId,
      stepId: stepOfKind(setup.steps, "check").id,
      value: { kind: "check", optionId: "likely" },
    });

    const opened = await db.query.steps.findMany({
      orderBy: { position: "asc" },
      where: { lessonId: setup.lesson.id },
    });

    const fixed = await publishLessonVersion({
      language: setup.lesson.language,
      lessonId: setup.lesson.id,
      replaces: 1,
      screens: opened.map((step) => ({
        content: step.content as object,
        kind: step.kind,
        mathItem: null,
        provenance: {
          generatedAt: new Date(),
          model: "fix",
          promptVersion: "fix",
          runId: "fix",
          sources: [],
        },
        skillId: step.skillId,
      })),
      summary: { ideas: [{ text: "A fixed idea." }], shape: "hub" },
    });

    expect(fixed).toBe(2);

    await expect(
      answer({
        runId,
        stepId: stepOfKind(setup.steps, "typedAnswer").id,
        value: { kind: "typedAnswer", text: RIGHT_TYPED },
      }),
    ).resolves.toMatchObject({ result: { isCorrect: true }, status: "checked" });

    const lessonId = setup.lesson.id;
    const stepId = stepOfKind(setup.steps, "typedAnswer").id;
    const visit = await getLessonVisit({ lessonId });

    expect(visit.resume).toContainEqual(expect.objectContaining({ isCorrect: true, stepId }));

    const place = lessonPlace(stepId);

    await expect(updateLessonPlace({ input: { place, runId }, lessonId })).resolves.toStrictEqual({
      status: "updated",
    });

    await expect(getLessonVisit({ lessonId })).resolves.toMatchObject({ place });

    await expect(complete({ lessonId: setup.lesson.id, runId })).resolves.toMatchObject({
      completion: { brainPower: BOTH_RIGHT, correctCount: 2, incorrectCount: 0 },
      status: "completed",
    });

    await startRun(lessonId);

    await attemptFixture({
      answer: { practiceMistakeId: randomUUID() },
      stepId,
      userId: setup.user.id,
    });

    const reopened = await getPlayableLibraryLesson({ lessonId: setup.lesson.id });
    const openedIds = new Set(opened.map((step) => step.id));

    expect(reopened?.status).toBe("ready");

    expect(
      reopened?.status === "ready" &&
        reopened.lesson.steps.every((step) => !openedIds.has(step.id)),
    ).toBe(true);
  });

  it("finishes only the learner's own runs of that lesson", async () => {
    const { lesson, runId, user } = await playLesson();
    const other = await setupPlayableLesson();

    mockSession(user.id);

    await expect(complete({ lessonId: other.lesson.id, runId })).resolves.toStrictEqual({
      status: "notFound",
    });

    const stranger = await userFixture();
    mockSession(stranger.id);

    await expect(complete({ lessonId: lesson.id, runId })).resolves.toStrictEqual({
      status: "notFound",
    });

    await expect(complete({ lessonId: lesson.id, runId: randomUUID() })).resolves.toStrictEqual({
      status: "notFound",
    });

    mockSession(null);

    await expect(complete({ lessonId: lesson.id, runId })).resolves.toStrictEqual({
      status: "unauthorized",
    });
  });
});
