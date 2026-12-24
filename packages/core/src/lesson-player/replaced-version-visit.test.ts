import { and, found, prisma } from "@zoonk/db";
import { activityContentFixtures } from "@zoonk/testing/fixtures/activity-contents";
import { userFixture } from "@zoonk/testing/fixtures/users";
import { describe, expect, it } from "vitest";
import { mockSession } from "../_test-utils/mock-session";
import { publishLessonVersion } from "../_test-utils/publish-lesson-version";
import { lessonPlace } from "./_test-utils/lesson-place";
import { setupPlayableLesson, stepOfKind } from "./_test-utils/playable-lesson-setup";
import { checkLessonStep } from "./check-lesson-step";
import { completeLibraryLesson } from "./complete-library-lesson";
import { getLessonVisit, hasStartedLesson } from "./get-lesson-progress";
import { getPlayableLibraryLesson } from "./get-playable-library-lesson";
import { startLibraryLesson } from "./start-library-lesson";
import { updateLessonPlace } from "./update-lesson-place";

const TIME_ZONE = "UTC";

async function startRun(lessonId: string) {
  const outcome = await startLibraryLesson({ input: { timeZone: TIME_ZONE }, lessonId });

  if (outcome.status !== "started") {
    throw new Error(`Expected a started run, got ${outcome.status}`);
  }

  return outcome.run;
}

async function republish({
  language,
  lessonId,
  steps,
}: {
  language: string;
  lessonId: string;
  steps: { content: unknown; kind: string; skillId: string | null }[];
}) {
  const version = await publishLessonVersion({
    language,
    lessonId,
    replaces: 1,
    screens: steps.map((step) => ({
      content: step.content as object,
      kind: step.kind as never,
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

  if (version === null) {
    throw new Error("Expected the fix to publish");
  }
}

async function playedStepIds(lessonId: string) {
  const played = await getPlayableLibraryLesson({ lessonId });
  return played?.status === "ready" ? played.lesson.steps.map((step) => step.id) : [];
}

describe("a lesson replaced by its background fix while the learner plays it", () => {
  it("reopens an ungraded practice submitted before the first place save", async () => {
    const { lesson, steps } = await setupPlayableLesson({
      steps: [{ content: activityContentFixtures.sheet, kind: "activity" }],
    });

    const lessonId = lesson.id;
    const { runId } = await startRun(lessonId);
    const stepId = stepOfKind(steps, "activity").id;

    const answer = {
      answer: {
        inputs: [
          { name: "leisure", value: 100 },
          { name: "savings", value: 200 },
        ],
        kind: "inputs" as const,
      },
      kind: "activity" as const,
    };

    await expect(
      checkLessonStep({ input: { answer, durationMs: 1000, runId, timeZone: TIME_ZONE }, stepId }),
    ).resolves.toMatchObject({ result: { checked: false }, status: "checked" });

    await republish({ language: lesson.language, lessonId, steps });

    const saved = {
      answer,
      result: { checked: false, readings: { derived: [{ value: 1200 }] } },
      stepId,
    };

    await expect(getLessonVisit({ lessonId })).resolves.toMatchObject({ resume: [saved] });
    await expect(startRun(lessonId)).resolves.toMatchObject({ answers: [saved], runId });
  });

  it.each([{ guest: false }, { guest: true }])(
    "keeps the version, place and answers the learner started (guest: $guest)",
    async ({ guest }) => {
      const { lesson, steps, user } = await setupPlayableLesson({
        guest,
        steps: ["hook", "explanation", "check", "summary"],
      });

      const lessonId = lesson.id;
      const run = await startRun(lessonId);
      const hook = stepOfKind(steps, "hook");
      const check = stepOfKind(steps, "check");
      const guess = { optionId: "yes", stepId: hook.id };
      const place = { ...lessonPlace(check.id), guesses: [guess] };

      await expect(
        updateLessonPlace({ input: { place, runId: run.runId }, lessonId }),
      ).resolves.toStrictEqual({ status: "updated" });

      await republish({ language: lesson.language, lessonId, steps });

      const firstVersion = steps.map((step) => step.id);

      await expect(playedStepIds(lessonId)).resolves.toStrictEqual(firstVersion);
      await expect(getLessonVisit({ lessonId })).resolves.toMatchObject({ place, resume: [] });
      await expect(hasStartedLesson({ lessonId })).resolves.toBe(true);
      await expect(startRun(lessonId)).resolves.toMatchObject({ place, runId: run.runId });

      await expect(
        checkLessonStep({
          input: {
            answer: { kind: "check", optionId: "likely" },
            durationMs: 1000,
            runId: run.runId,
            timeZone: TIME_ZONE,
          },
          stepId: check.id,
        }),
      ).resolves.toMatchObject({ status: "checked" });

      const summary = { ...lessonPlace(stepOfKind(steps, "summary").id), guesses: [guess] };

      await expect(
        updateLessonPlace({ input: { place: summary, runId: run.runId }, lessonId }),
      ).resolves.toStrictEqual({ status: "updated" });

      await expect(getLessonVisit({ lessonId })).resolves.toMatchObject({
        place: summary,
        resume: [{ stepId: check.id }],
      });

      await expect(playedStepIds(lessonId)).resolves.toStrictEqual(firstVersion);

      const other = await userFixture();
      mockSession(other.id);

      const fixed = await prisma.orm.public.Step.where({ lessonId, version: 2 })
        .orderBy((row) => row.position.asc())
        .select("id")
        .all();

      await expect(playedStepIds(lessonId)).resolves.toStrictEqual(fixed.map((step) => step.id));

      mockSession(user.id);

      await expect(
        completeLibraryLesson({ input: { runId: run.runId, timeZone: TIME_ZONE }, lessonId }),
      ).resolves.toMatchObject({ status: "completed" });

      await expect(playedStepIds(lessonId)).resolves.toStrictEqual(fixed.map((step) => step.id));
    },
  );

  it("serves the replaced screens without the fix's map and ignores a save from the other version", async () => {
    const { lesson, steps } = await setupPlayableLesson({ steps: ["explanation", "check"] });
    const lessonId = lesson.id;

    await found(
      prisma.orm.public.Lesson.where({ id: lessonId }).updateAll({
        summary: { ideas: [{ text: "The first map." }], shape: "hub" },
      }),
    );

    const run = await startRun(lessonId);
    const place = lessonPlace(stepOfKind(steps, "explanation").id);

    await updateLessonPlace({ input: { place, runId: run.runId }, lessonId });
    await republish({ language: lesson.language, lessonId, steps });

    await expect(getPlayableLibraryLesson({ lessonId })).resolves.toMatchObject({
      lesson: { steps: steps.map((step) => ({ id: step.id })), summary: null },
    });

    const fixedCheck = await prisma.orm.public.Step.where({
      kind: "check",
      lessonId,
      version: 2,
    }).firstOrThrow();

    await expect(
      updateLessonPlace({
        input: { place: lessonPlace(fixedCheck.id), runId: run.runId },
        lessonId,
      }),
    ).resolves.toStrictEqual({ status: "ignored" });

    await expect(getLessonVisit({ lessonId })).resolves.toMatchObject({ place });
  });

  it("starts the fixed version once the replaced one's screens are gone", async () => {
    const { lesson, steps } = await setupPlayableLesson({ steps: ["explanation", "check"] });
    const lessonId = lesson.id;
    const run = await startRun(lessonId);
    const place = lessonPlace(stepOfKind(steps, "check").id);

    await updateLessonPlace({ input: { place, runId: run.runId }, lessonId });
    await republish({ language: lesson.language, lessonId, steps });

    await prisma.orm.public.Step.where((row) =>
      and(row.lessonId.eq(lessonId), row.retiredAt.isNotNull()),
    ).deleteAndCount();

    const fixed = await prisma.orm.public.Step.where({ lessonId })
      .orderBy((row) => row.position.asc())
      .select("id")
      .all();

    await expect(playedStepIds(lessonId)).resolves.toStrictEqual(fixed.map((step) => step.id));
    await expect(getLessonVisit({ lessonId })).resolves.not.toHaveProperty("place");
  });
});
