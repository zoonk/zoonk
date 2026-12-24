import { and, prisma } from "@zoonk/db";
import { describe, expect, it, vi } from "vitest";
import { freezeClock } from "../_test-utils/frozen-clock";
import { publishLessonVersion } from "../_test-utils/publish-lesson-version";
import { setupPlayableLesson, stepOfKind } from "./_test-utils/playable-lesson-setup";
import { checkLessonStep } from "./check-lesson-step";
import { completeLibraryLesson } from "./complete-library-lesson";
import { startLibraryLesson } from "./start-library-lesson";

async function startRun(lessonId: string) {
  const result = await startLibraryLesson({ input: { timeZone: "UTC" }, lessonId });

  if (result.status !== "started") {
    throw new Error(`Expected a started run, got ${result.status}`);
  }

  return result.run.runId;
}

describe("completed lesson version replay", () => {
  it.each([
    [false, 0],
    [true, 0],
    [false, 60_000],
    [true, 60_000],
  ] as const)(
    "replays after a later version is answered (earlier choice answer: %s, elapsed ms: %s)",
    async (answerChoice, elapsedMs) => {
      freezeClock();

      const setup = await setupPlayableLesson({
        steps: answerChoice ? ["check", "typedAnswer", "summary"] : ["typedAnswer", "summary"],
      });

      const lessonId = setup.lesson.id;
      const runId = await startRun(lessonId);

      if (answerChoice) {
        const checked = await checkLessonStep({
          input: {
            answer: { kind: "check", optionId: "likely" },
            durationMs: 1000,
            runId,
            timeZone: "UTC",
          },
          stepId: stepOfKind(setup.steps, "check").id,
        });

        if (checked.status !== "checked") {
          throw new Error(`Expected a checked answer, got ${checked.status}`);
        }
      }

      const skippedWritingStepIds = [stepOfKind(setup.steps, "typedAnswer").id];

      const completed = await completeLibraryLesson({
        input: { runId, skippedWritingStepIds, timeZone: "UTC" },
        lessonId,
      });

      if (completed.status !== "completed") {
        throw new Error(`Expected completion, got ${completed.status}`);
      }

      const savedRun = await prisma.orm.public.LearningEvent.where({ id: runId }).firstOrThrow();

      const expected = {
        completion: {
          brainPower: completed.completion.brainPower,
          correctCount: answerChoice ? 1 : 0,
          energyDelta: completed.completion.energyDelta,
          incorrectCount: 0,
          isFirstCompletion: true,
          seconds: completed.completion.seconds,
          studyBlock: null,
          totalBrainPower: completed.completion.totalBrainPower,
        },
        status: "completed",
      };

      vi.setSystemTime(new Date(Date.now() + elapsedMs));

      await publishLessonVersion({
        language: setup.lesson.language,
        lessonId,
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

      const laterRunId = await startRun(lessonId);

      const laterStep = await prisma.orm.public.Step.where({
        kind: "typedAnswer",
        lessonId,
        version: 2,
      }).firstOrThrow();

      await expect(
        checkLessonStep({
          input: {
            answer: { kind: "typedAnswer", text: "It shows where the electron is likely to be" },
            durationMs: 1000,
            runId: laterRunId,
            timeZone: "UTC",
          },
          stepId: laterStep.id,
        }),
      ).resolves.toMatchObject({ status: "checked" });

      await expect(
        prisma.orm.public.Attempt.where({
          stepId: laterStep.id,
          userId: setup.user.id,
        }).firstOrThrow(),
      ).resolves.toMatchObject({ answeredAt: new Date(), stepId: laterStep.id });

      await expect(
        completeLibraryLesson({ input: { runId, timeZone: "UTC" }, lessonId }),
      ).resolves.toMatchObject(expected);

      await expect(
        completeLibraryLesson({
          input: { runId, skippedWritingStepIds, timeZone: "UTC" },
          lessonId,
        }),
      ).resolves.toMatchObject(expected);

      await prisma.orm.public.Step.where((row) =>
        and(row.lessonId.eq(lessonId), row.retiredAt.isNotNull()),
      ).deleteAndCount();

      await expect(
        completeLibraryLesson({ input: { runId, timeZone: "UTC" }, lessonId }),
      ).resolves.toMatchObject(expected);

      await expect(
        prisma.orm.public.LearningEvent.where({ id: runId }).firstOrThrow(),
      ).resolves.toStrictEqual(savedRun);
    },
  );
});
