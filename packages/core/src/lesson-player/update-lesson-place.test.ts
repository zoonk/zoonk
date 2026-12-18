import { prisma } from "@zoonk/db";
import { challengeCaseFixture } from "@zoonk/testing/fixtures/challenge-contents";
import { goalFixture, planFixture, planItemFixture } from "@zoonk/testing/fixtures/goals";
import { stepVariantFixture } from "@zoonk/testing/fixtures/library-steps";
import { userFixture } from "@zoonk/testing/fixtures/users";
import { MS_PER_DAY, MS_PER_WEEK } from "@zoonk/utils/date";
import { describe, expect, it } from "vitest";
import { mockSession } from "../_test-utils/mock-session";
import { lessonPlace } from "./_test-utils/lesson-place";
import { lessonRunFixture } from "./_test-utils/lesson-run-fixture";
import { setupPlayableLesson, stepOfKind } from "./_test-utils/playable-lesson-setup";
import { completeLibraryLesson } from "./complete-library-lesson";
import { getLessonVisit, hasStartedLesson } from "./get-lesson-progress";
import { startLibraryLesson } from "./start-library-lesson";
import { updateLessonPlace } from "./update-lesson-place";

describe(updateLessonPlace, () => {
  it("keeps the guess and reading across concurrent saves and a new sitting without claiming a grade", async () => {
    const { lesson, user, steps } = await setupPlayableLesson({
      guest: true,
      steps: ["hook", "explanation", "workedExample", "check"],
    });

    const lessonId = lesson.id;

    const { id: runId } = await lessonRunFixture({
      lessonId,
      startedAt: new Date(Date.now() - MS_PER_DAY),
      userId: user.id,
    });

    const guess = { optionId: "yes", stepId: stepOfKind(steps, "hook").id };
    const stepId = stepOfKind(steps, "workedExample").id;
    const reading = { ...lessonPlace(stepId), examples: [{ shown: 2, stepId }] };
    const reveal = { ...lessonPlace(guess.stepId), guesses: [guess] };

    await Promise.all(
      [reading, reveal].map((place) => updateLessonPlace({ input: { place, runId }, lessonId })),
    );

    await expect(
      updateLessonPlace({ input: { place: reveal, runId }, lessonId }),
    ).resolves.toStrictEqual({ status: "ignored" });

    const expected = { ...reading, guesses: [guess] };

    await expect(hasStartedLesson({ lessonId })).resolves.toBe(true);

    await expect(getLessonVisit({ lessonId })).resolves.toMatchObject({
      place: expected,
      resume: [],
    });

    const start = await startLibraryLesson({ input: { timeZone: "UTC" }, lessonId });

    expect(start).toMatchObject({
      run: { answers: [], place: expected, runId: expect.not.stringMatching(runId) },
      status: "started",
    });

    await expect(
      completeLibraryLesson({ input: { runId, timeZone: "UTC" }, lessonId }),
    ).resolves.toMatchObject({ status: "invalid" });

    const other = await userFixture();
    mockSession(other.id);

    await expect(
      updateLessonPlace({ input: { place: reading, runId }, lessonId }),
    ).resolves.toStrictEqual({ status: "notFound" });

    await expect(getLessonVisit({ lessonId })).resolves.not.toHaveProperty("place");
  });

  it("keeps the confirmed branch and ignores a different path, a foreign step and an impossible skip", async () => {
    const { lesson, user, steps } = await setupPlayableLesson({ steps: ["challenge"] });
    const lessonId = lesson.id;
    const { id: runId } = await lessonRunFixture({ lessonId, userId: user.id });
    const stepId = stepOfKind(steps, "challenge").id;
    const base = lessonPlace(stepId);
    const save = (place: typeof base) => updateLessonPlace({ input: { place, runId }, lessonId });
    const path = (id: string) => ({ ...base, challenges: [{ choiceIds: [id], stepId }] });

    await expect(save(path("unknown"))).resolves.toStrictEqual({ status: "ignored" });

    await expect(save({ ...base, samples: [stepId] })).resolves.toStrictEqual({
      status: "ignored",
    });

    await expect(save({ ...base, stepId: lessonId })).resolves.toStrictEqual({ status: "ignored" });
    await expect(save(path("launch"))).resolves.toStrictEqual({ status: "updated" });
    await expect(save(path("ask-sample"))).resolves.toStrictEqual({ status: "ignored" });

    await expect(getLessonVisit({ lessonId })).resolves.toMatchObject({
      place: path("launch"),
      resume: [],
    });
  });

  it("keeps a path through the learner's field version of the case", async () => {
    const { lesson, user, steps } = await setupPlayableLesson({ steps: ["challenge"] });
    const lessonId = lesson.id;
    const stepId = stepOfKind(steps, "challenge").id;

    const goal = await goalFixture({
      details: { field: "nursing", purpose: "work", role: "Nurse" },
      userId: user.id,
    });

    const plan = await planFixture({ goalId: goal.id });
    await planItemFixture({ lessonId, planId: plan.id });

    const shared = challengeCaseFixture();

    const nodes = shared.nodes.map((node) =>
      node.id === shared.startNodeId
        ? {
            ...node,
            choices: node.choices.map((choice) => ({ ...choice, id: `ward-${choice.id}` })),
          }
        : node,
    );

    await stepVariantFixture({
      content: { ...shared, nodes },
      key: "nursing",
      kind: "field",
      stepId,
    });

    const { id: runId } = await lessonRunFixture({ lessonId, userId: user.id });
    const place = { ...lessonPlace(stepId), challenges: [{ choiceIds: ["ward-launch"], stepId }] };

    await expect(updateLessonPlace({ input: { place, runId }, lessonId })).resolves.toStrictEqual({
      status: "updated",
    });

    await expect(getLessonVisit({ lessonId })).resolves.toMatchObject({ place });
  });

  it("does not carry a held place into a replacement lesson or a new week", async () => {
    const { lesson, user, steps } = await setupPlayableLesson({ steps: ["explanation", "check"] });
    const lessonId = lesson.id;
    const { id: runId } = await lessonRunFixture({ lessonId, userId: user.id });
    const place = lessonPlace(stepOfKind(steps, "check").id);
    const resend = () => updateLessonPlace({ input: { place, runId }, lessonId });

    await expect(resend()).resolves.toStrictEqual({ status: "updated" });

    await prisma.step.updateMany({ data: { retiredAt: new Date() }, where: { lessonId } });

    await expect(resend()).resolves.toStrictEqual({ status: "ignored" });
    await expect(hasStartedLesson({ lessonId })).resolves.toBe(false);

    await prisma.learningEvent.update({
      data: { startedAt: new Date(Date.now() - MS_PER_WEEK - MS_PER_DAY) },
      where: { id: runId },
    });

    await expect(resend()).resolves.toStrictEqual({ status: "notFound" });
  });

  it("restores the sample without an attempt and drops the place after finish, even on a late save", async () => {
    const { lesson, steps, user } = await setupPlayableLesson({
      steps: ["typedAnswer", "summary"],
    });

    const lessonId = lesson.id;
    const { id: runId } = await lessonRunFixture({ lessonId, userId: user.id });
    const samples = [stepOfKind(steps, "typedAnswer").id];
    const place = { ...lessonPlace(stepOfKind(steps, "summary").id), samples };
    const save = () => updateLessonPlace({ input: { place, runId }, lessonId });
    await save();

    await expect(getLessonVisit({ lessonId })).resolves.toMatchObject({ place, resume: [] });

    await expect(
      completeLibraryLesson({
        input: { runId, skippedWritingStepIds: samples, timeZone: "UTC" },
        lessonId,
      }),
    ).resolves.toMatchObject({ status: "completed" });

    await expect(save()).resolves.toStrictEqual({ status: "notFound" });
    await expect(getLessonVisit({ lessonId })).resolves.not.toHaveProperty("place");
    await expect(prisma.attempt.count({ where: { userId: user.id } })).resolves.toBe(0);
  });
});
