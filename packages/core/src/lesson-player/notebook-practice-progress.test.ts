import { randomUUID } from "node:crypto";
import { db, matching, tables } from "@zoonk/db";
import { mistakeFixture } from "@zoonk/testing/fixtures/learner";
import { describe, expect, it } from "vitest";
import { answerMistakePractice } from "../mistakes/answer-mistake-practice";
import { type MistakePracticeAnswerInput } from "../mistakes/contract";
import { setupPlayableLesson, stepOfKind } from "./_test-utils/playable-lesson-setup";
import { checkLessonStep } from "./check-lesson-step";
import { completeLibraryLesson } from "./complete-library-lesson";
import { type LessonStepAnswer } from "./contract";
import { getLessonVisit } from "./get-lesson-progress";
import { startLibraryLesson } from "./start-library-lesson";

const LESSON = ["hook", "explanation", "check", "typedAnswer", "summary"] as const;
const RIGHT_TYPED = "It shows where the electron is likely to be";
const YESTERDAY = new Date(Date.now() - 86_400_000);

async function start(lessonId: string) {
  const outcome = await startLibraryLesson({ input: { timeZone: "UTC" }, lessonId });

  if (outcome.status !== "started") {
    throw new Error(`Expected a started run, got ${outcome.status}`);
  }

  return outcome.run;
}

async function openLessonWithMistake() {
  const setup = await setupPlayableLesson({ steps: [...LESSON] });
  const check = stepOfKind(setup.steps, "check");
  const typed = stepOfKind(setup.steps, "typedAnswer");

  const mistake = await mistakeFixture({
    createdAt: YESTERDAY,
    skillId: setup.skill.id,
    stepId: check.id,
    userId: setup.user.id,
  });

  const run = await start(setup.lesson.id);

  const practice = async (
    answer: Extract<MistakePracticeAnswerInput, { stepId: string }>["answer"],
  ) => {
    const result = await answerMistakePractice({
      input: {
        answer,
        attemptId: randomUUID(),
        durationMs: 2000,
        stepId: check.id,
        timeZone: "UTC",
      },
      mistakeId: mistake.id,
    });

    expect(result).toMatchObject({ status: "ready" });
  };

  const answer = (stepId: string, value: LessonStepAnswer) =>
    checkLessonStep({
      input: { answer: value, durationMs: 5000, runId: run.runId, timeZone: "UTC" },
      stepId,
    });

  const complete = () =>
    completeLibraryLesson({
      input: { runId: run.runId, timeZone: "UTC" },
      lessonId: setup.lesson.id,
    });

  return { ...setup, answer, check, complete, practice, typed };
}

describe("practicing a lesson's mistake in the notebook while the lesson is open", () => {
  it("reopens the lesson where the learner left it, without the notebook's answers", async () => {
    const { check, lesson, practice, user } = await openLessonWithMistake();

    await practice({ dontKnow: true });

    await expect(
      db.$count(tables.attempts, matching.attempts({ stepId: check.id, userId: user.id })),
    ).resolves.toBe(1);

    const [visit, resumed] = await Promise.all([
      getLessonVisit({ lessonId: lesson.id }),
      start(lesson.id),
    ]);

    expect(visit.resume).toStrictEqual([]);
    expect(resumed.answers).toStrictEqual([]);
  });

  it("asks the lesson's screen again and finishes on the lesson's own answers", async () => {
    const { answer, check, complete, practice, typed } = await openLessonWithMistake();

    await practice({ kind: "check", optionId: "likely" });
    await answer(typed.id, { kind: "typedAnswer", text: RIGHT_TYPED });

    await expect(complete()).resolves.toStrictEqual({ status: "invalid" });

    await expect(answer(check.id, { kind: "check", optionId: "size" })).resolves.toMatchObject({
      result: { isCorrect: false, savedMistake: true },
      status: "checked",
    });

    await expect(complete()).resolves.toMatchObject({
      completion: { correctCount: 1, incorrectCount: 1 },
      status: "completed",
    });
  });
});
