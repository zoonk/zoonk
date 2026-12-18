import { prisma } from "@zoonk/db";
import { CASE_STRONG_PATH, CASE_WEAK_PATH } from "@zoonk/testing/fixtures/chapter-case";
import { describe, expect, it } from "vitest";
import {
  setupPlayableLesson,
  stepOfKind,
} from "../../lesson-player/_test-utils/playable-lesson-setup";
import { checkLessonStep } from "../../lesson-player/check-lesson-step";
import { completeLibraryLesson } from "../../lesson-player/complete-library-lesson";
import { startLibraryLesson } from "../../lesson-player/start-library-lesson";

const TIME_ZONE = "UTC";

type Choices = typeof CASE_STRONG_PATH;

async function playChallenge(choices: Choices) {
  const setup = await setupPlayableLesson({ steps: ["simulation"] });

  const started = await startLibraryLesson({
    input: { timeZone: TIME_ZONE },
    lessonId: setup.lesson.id,
  });

  if (started.status !== "started") {
    throw new Error(`Expected a started run, got ${started.status}`);
  }

  const { runId } = started.run;
  const step = stepOfKind(setup.steps, "simulation");

  const checked = await checkLessonStep({
    input: {
      answer: { choices, kind: "simulation" },
      durationMs: 120_000,
      runId,
      timeZone: TIME_ZONE,
    },
    stepId: step.id,
  });

  return { ...setup, checked, runId, step };
}

describe("playing a challenge lesson", () => {
  it("records a strong path as right with its score and the ending as the why", async () => {
    const { checked, lesson, runId, step, user } = await playChallenge(CASE_STRONG_PATH);

    expect(checked).toMatchObject({
      result: {
        feedback: "Version B went to everyone: 3.1% → 3.7%, or 19% more purchases per visit.",
        isCorrect: true,
        savedMistake: false,
        score: 1,
      },
      status: "checked",
    });

    await expect(
      prisma.attempt.findFirstOrThrow({ where: { stepId: step.id, userId: user.id } }),
    ).resolves.toMatchObject({
      answer: { choices: CASE_STRONG_PATH, kind: "simulation" },
      isCorrect: true,
      score: 1,
    });

    await expect(
      completeLibraryLesson({ input: { runId, timeZone: TIME_ZONE }, lessonId: lesson.id }),
    ).resolves.toMatchObject({
      completion: { correctCount: 1, incorrectCount: 0 },
      status: "completed",
    });
  });

  it("lets a weak path finish the lesson without a mistakes notebook entry", async () => {
    const { checked, lesson, runId, user } = await playChallenge(CASE_WEAK_PATH);

    expect(checked).toMatchObject({ result: { isCorrect: false, savedMistake: false, score: 0 } });

    await expect(prisma.mistake.count({ where: { userId: user.id } })).resolves.toBe(0);

    await expect(
      completeLibraryLesson({ input: { runId, timeZone: TIME_ZONE }, lessonId: lesson.id }),
    ).resolves.toMatchObject({
      completion: { correctCount: 0, incorrectCount: 1 },
      status: "completed",
    });
  });

  it("refuses a path that doesn't end", async () => {
    const { checked } = await playChallenge(CASE_STRONG_PATH.slice(0, 1));

    expect(checked).toStrictEqual({ status: "invalid" });
  });
});
