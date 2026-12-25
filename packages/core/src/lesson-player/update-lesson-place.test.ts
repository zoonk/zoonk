import { db, eq, tables } from "@zoonk/db";
import { activityContentFixtures } from "@zoonk/testing/fixtures/activity-contents";
import { libraryStepFixture } from "@zoonk/testing/fixtures/library-steps";
import { userFixture } from "@zoonk/testing/fixtures/users";
import { MS_PER_DAY, MS_PER_WEEK } from "@zoonk/utils/date";
import { describe, expect, it } from "vitest";
import { mockSession } from "../_test-utils/mock-session";
import { lessonPlace } from "./_test-utils/lesson-place";
import { lessonRunFixture } from "./_test-utils/lesson-run-fixture";
import { setupPlayableLesson, stepOfKind } from "./_test-utils/playable-lesson-setup";
import { checkLessonStep } from "./check-lesson-step";
import { completeLibraryLesson } from "./complete-library-lesson";
import { getLessonVisit, hasStartedLesson } from "./get-lesson-progress";
import { getPlayableLibraryLesson } from "./get-playable-library-lesson";
import { startLibraryLesson } from "./start-library-lesson";
import { updateLessonPlace } from "./update-lesson-place";

const draft = (revision: number) => ({
  answer: null,
  revision,
  shown: 1,
  work: { selection: String(revision) },
});

describe(updateLessonPlace, () => {
  it("reopens the submitted practice after publication replaces every step", async () => {
    const content = {
      ...activityContentFixtures.categorize,
      practice: activityContentFixtures.sheet.practice,
    };

    const { lesson, user, steps } = await setupPlayableLesson({
      steps: [{ content, kind: "activity" }, "check"],
    });

    const lessonId = lesson.id;
    const { id: runId } = await lessonRunFixture({ lessonId, userId: user.id });
    const stepId = stepOfKind(steps, "activity").id;

    const answer = {
      answer: { kind: "assignment", pairs: { i1: "physical", i2: "physical", i3: "chemical" } },
      kind: "activity",
    } as const;

    const exercise = {
      ...lessonPlace(stepId),
      draft: draft(1),
      round: 0,
      view: "exercise" as const,
    };

    await updateLessonPlace({ input: { place: exercise, runId }, lessonId });

    await expect(
      checkLessonStep({ input: { answer, durationMs: 5000, runId, timeZone: "UTC" }, stepId }),
    ).resolves.toMatchObject({ result: { isCorrect: false }, status: "checked" });

    await db
      .update(tables.steps)
      .set({ retiredAt: new Date() })
      .where(eq(tables.steps.lessonId, lessonId));

    await expect(
      updateLessonPlace({ input: { place: { ...exercise, draft: draft(2) }, runId }, lessonId }),
    ).resolves.toStrictEqual({ status: "ignored" });

    await libraryStepFixture({ lessonId, position: 0, version: 2 });
    const place = { ...lessonPlace(stepId), round: 0, view: "debrief" as const };

    await expect(getLessonVisit({ lessonId })).resolves.toMatchObject({
      place,
      resume: [{ answer, isCorrect: false, stepId }],
    });

    await expect(getPlayableLibraryLesson({ lessonId })).resolves.toMatchObject({
      lesson: { steps: [{ id: stepId }, { kind: "check" }] },
    });
  });

  it("keeps a practice exercise ahead of a late bridge, without treating a place as an answer", async () => {
    const { lesson, user, steps } = await setupPlayableLesson({
      steps: [{ content: activityContentFixtures.sheet, kind: "activity" }],
    });

    const lessonId = lesson.id;
    const { id: runId } = await lessonRunFixture({ lessonId, userId: user.id });
    const stepId = stepOfKind(steps, "activity").id;

    const save = (view: "exercise" | "bridge" | "debrief", revision?: number) =>
      updateLessonPlace({
        input: {
          place: {
            ...lessonPlace(stepId),
            round: 0,
            view,
            ...(revision && { draft: draft(revision) }),
          },
          runId,
        },
        lessonId,
      });

    await Promise.all([save("exercise", 2), save("exercise", 3), save("bridge")]);

    await expect(save("exercise", 1)).resolves.toStrictEqual({ status: "ignored" });

    await expect(getLessonVisit({ lessonId })).resolves.toMatchObject({
      place: { draft: draft(3), round: 0, stepId, view: "exercise" },
      resume: [],
    });

    await save("debrief");
    await save("exercise", 4);

    const visit = await getLessonVisit({ lessonId });

    expect(visit.place?.draft).toBeUndefined();

    const retry = { draft: draft(1), revision: 1, round: 0, stepId };
    const place = { ...lessonPlace(stepId), retry };
    await updateLessonPlace({ input: { place, runId }, lessonId });

    await expect(getLessonVisit({ lessonId })).resolves.toMatchObject({
      place: { retry, view: "debrief" },
      resume: [],
    });

    const cleared = { ...place, retry: { revision: 2, round: 0, stepId } };
    await updateLessonPlace({ input: { place: cleared, runId }, lessonId });

    await expect(updateLessonPlace({ input: { place, runId }, lessonId })).resolves.toStrictEqual({
      status: "ignored",
    });

    const reopened = await getLessonVisit({ lessonId });

    expect(reopened.place?.retry?.draft).toBeUndefined();

    await expect(
      completeLibraryLesson({ input: { runId, timeZone: "UTC" }, lessonId }),
    ).resolves.toMatchObject({ status: "invalid" });
  });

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

  it("does not carry a held place into a replacement lesson or a new week", async () => {
    const { lesson, user, steps } = await setupPlayableLesson({ steps: ["explanation", "check"] });
    const lessonId = lesson.id;
    const { id: runId } = await lessonRunFixture({ lessonId, userId: user.id });
    const place = lessonPlace(stepOfKind(steps, "check").id);
    const resend = () => updateLessonPlace({ input: { place, runId }, lessonId });

    await expect(resend()).resolves.toStrictEqual({ status: "updated" });

    await db
      .update(tables.steps)
      .set({ retiredAt: new Date() })
      .where(eq(tables.steps.lessonId, lessonId));

    await expect(resend()).resolves.toStrictEqual({ status: "ignored" });
    await expect(hasStartedLesson({ lessonId })).resolves.toBe(false);

    await db
      .update(tables.learningEvents)
      .set({ startedAt: new Date(Date.now() - MS_PER_WEEK - MS_PER_DAY) })
      .where(eq(tables.learningEvents.id, runId));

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
    await expect(db.$count(tables.attempts, eq(tables.attempts.userId, user.id))).resolves.toBe(0);
  });
});
