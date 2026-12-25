import { randomUUID } from "node:crypto";
import { db, eq, matching, tables } from "@zoonk/db";
import { describe, expect, it } from "vitest";
import { republishLesson } from "../_test-utils/publish-lesson-version";
import { setupPlayableLesson } from "./_test-utils/playable-lesson-setup";
import { startRun } from "./_test-utils/start-run";
import { checkLessonStep } from "./check-lesson-step";
import { completeLibraryLesson } from "./complete-library-lesson";

const TIME_ZONE = "UTC";

async function setupHalfAnsweredLesson() {
  const setup = await setupPlayableLesson({ steps: ["check", "check", "summary"] });
  const [answered, unplayable] = setup.steps.filter((step) => step.kind === "check");
  const { runId } = await startRun(setup.lesson.id);

  await checkLessonStep({
    input: {
      answer: { kind: "check", optionId: "likely" },
      durationMs: 5000,
      runId,
      timeZone: TIME_ZONE,
    },
    stepId: answered!.id,
  });

  return { runId, setup, unplayable: unplayable! };
}

describe("screens the app can't show", () => {
  it("finishes the lesson without the screen the app couldn't show, adding no answer or mistake for it", async () => {
    const { runId, setup, unplayable } = await setupHalfAnsweredLesson();

    await expect(
      completeLibraryLesson({ input: { runId, timeZone: TIME_ZONE }, lessonId: setup.lesson.id }),
    ).resolves.toStrictEqual({ status: "invalid" });

    await expect(
      completeLibraryLesson({
        input: { runId, timeZone: TIME_ZONE, unplayableStepIds: [unplayable.id] },
        lessonId: setup.lesson.id,
      }),
    ).resolves.toMatchObject({
      completion: { correctCount: 1, incorrectCount: 0 },
      status: "completed",
    });

    await expect(
      db.$count(
        tables.attempts,
        matching.attempts({ stepId: unplayable.id, userId: setup.user.id }),
      ),
    ).resolves.toBe(0);

    await expect(
      db.$count(tables.mistakes, eq(tables.mistakes.userId, setup.user.id)),
    ).resolves.toBe(0);
  });

  it("finishes the cached version the app opened after the lesson was rewritten", async () => {
    const setup = await setupPlayableLesson({ steps: ["explanation", "check", "summary"] });
    const unplayable = setup.steps.find((step) => step.kind === "check")!;

    await republishLesson({
      language: setup.lesson.language,
      lessonId: setup.lesson.id,
      steps: setup.steps,
    });

    const { runId } = await startRun(setup.lesson.id);

    await expect(
      completeLibraryLesson({
        input: { runId, timeZone: TIME_ZONE, unplayableStepIds: [unplayable.id] },
        lessonId: setup.lesson.id,
      }),
    ).resolves.toMatchObject({
      completion: { correctCount: 0, incorrectCount: 0 },
      status: "completed",
    });
  });

  it("excuses nothing for a screen outside the lesson", async () => {
    const { runId, setup } = await setupHalfAnsweredLesson();

    await expect(
      completeLibraryLesson({
        input: { runId, timeZone: TIME_ZONE, unplayableStepIds: [randomUUID()] },
        lessonId: setup.lesson.id,
      }),
    ).resolves.toStrictEqual({ status: "invalid" });
  });
});
