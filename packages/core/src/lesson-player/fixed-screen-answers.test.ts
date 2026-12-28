import { type Step, db, eq, foundRow, matching, tables } from "@zoonk/db";
import { languageLessonFixture } from "@zoonk/testing/fixtures/playable-lessons";
import { playableStepContent } from "@zoonk/testing/fixtures/playable-step-contents";
import { userFixture } from "@zoonk/testing/fixtures/users";
import { MS_PER_MINUTE } from "@zoonk/utils/date";
import { describe, expect, it } from "vitest";
import { mockSession } from "../_test-utils/mock-session";
import { appliedFixFixture } from "../content-fixes/_test-utils/applied-fix";
import { type Json, toJson } from "../content-fixes/_utils/resolved-change";
import { answerStep } from "./_test-utils/answer-step";
import { lessonRunFixture } from "./_test-utils/lesson-run-fixture";
import { setupPlayableLesson, stepOfKind } from "./_test-utils/playable-lesson-setup";
import { startRun } from "./_test-utils/start-run";
import { checkLessonStep } from "./check-lesson-step";
import { completeLibraryLesson } from "./complete-library-lesson";
import { getPlayableLibraryLesson } from "./get-playable-library-lesson";

const TIME_ZONE = "UTC";

const check = playableStepContent.check;

/** The cloud question with its key moved: "the exact path" is now the option marked right. */
const movedKey = {
  ...check,
  options: check.options.map((option) => ({ ...option, isCorrect: option.id === "path" })),
};

const EXCUSED = {
  result: {
    checked: false,
    correctAnswer: null,
    feedback: null,
    isCorrect: false,
    savedMistake: false,
  },
  status: "checked",
};

async function fixScreen({
  content,
  decidedAt,
  step,
}: {
  content: Record<string, Json>;
  decidedAt?: Date;
  step: Pick<Step, "content" | "id" | "lessonId">;
}) {
  await db.update(tables.steps).set({ content }).where(eq(tables.steps.id, step.id));

  await appliedFixFixture({
    changes: [
      {
        fields: [{ after: content, before: toJson(step.content), field: "content" }],
        id: step.id,
        model: "Step",
        op: "set",
      },
    ],
    decidedAt,
    unitId: step.lessonId,
  });
}

function minutesAgo(count: number) {
  return new Date(Date.now() - count * MS_PER_MINUTE);
}

async function languageRunFixture() {
  const [user, fixture] = await Promise.all([userFixture(), languageLessonFixture()]);
  const run = await lessonRunFixture({ lessonId: fixture.lesson.id, userId: user.id });
  mockSession(user.id);

  return { ...fixture, run, user };
}

async function savedAnswers({ stepId, userId }: { stepId: string; userId: string }) {
  const [attempts, mistakes] = await Promise.all([
    db.$count(tables.attempts, matching.attempts({ stepId, userId })),
    db.$count(tables.mistakes, matching.mistakes({ stepId, userId })),
  ]);

  return { attempts, mistakes };
}

describe("answers to a screen fixed during the run", () => {
  it("judges an answer given before its run by when it was given", async () => {
    const { lesson, steps, user } = await setupPlayableLesson({ steps: ["check"] });
    const step = stepOfKind(steps, "check");
    const run = await lessonRunFixture({ lessonId: lesson.id, userId: user.id });
    await fixScreen({ content: movedKey, decidedAt: minutesAgo(30), step });

    const answer = () =>
      checkLessonStep({
        input: {
          answer: { kind: "check", optionId: "likely" },
          answeredAt: minutesAgo(60).toISOString(),
          durationMs: 1000,
          runId: run.id,
          timeZone: TIME_ZONE,
        },
        stepId: step.id,
      });

    await expect(answer()).resolves.toMatchObject(EXCUSED);

    await lessonRunFixture({
      endedAt: minutesAgo(20),
      lessonId: lesson.id,
      startedAt: minutesAgo(40),
      userId: user.id,
    });

    await expect(answer()).resolves.toStrictEqual({ status: "runEnded" });

    await expect(savedAnswers({ stepId: step.id, userId: user.id })).resolves.toStrictEqual({
      attempts: 0,
      mistakes: 0,
    });
  });

  it("excuses a choice the fix made wrong and records one right under the fix", async () => {
    const { lesson, steps, user } = await setupPlayableLesson({ steps: ["check"] });
    const step = stepOfKind(steps, "check");
    const run = await lessonRunFixture({ lessonId: lesson.id, userId: user.id });

    await fixScreen({ content: movedKey, step });

    await expect(
      answerStep({ runId: run.id, stepId: step.id, value: { kind: "check", optionId: "likely" } }),
    ).resolves.toMatchObject(EXCUSED);

    await expect(savedAnswers({ stepId: step.id, userId: user.id })).resolves.toStrictEqual({
      attempts: 0,
      mistakes: 0,
    });

    await expect(
      answerStep({ runId: run.id, stepId: step.id, value: { kind: "check", optionId: "path" } }),
    ).resolves.toMatchObject({ result: { checked: true, isCorrect: true }, status: "checked" });

    await expect(savedAnswers({ stepId: step.id, userId: user.id })).resolves.toMatchObject({
      attempts: 1,
    });
  });

  it.each([
    { excused: true, fixedBeforeStartMinutes: 3 },
    { excused: false, fixedBeforeStartMinutes: 10 },
  ])(
    "counts a fix applied $fixedBeforeStartMinutes minutes before the run started as seen: excused $excused",
    async ({ excused, fixedBeforeStartMinutes }) => {
      const { lesson, steps, user } = await setupPlayableLesson({ steps: ["check"] });
      const step = stepOfKind(steps, "check");
      const run = await lessonRunFixture({ lessonId: lesson.id, userId: user.id });

      await fixScreen({
        content: movedKey,
        decidedAt: new Date(run.startedAt.getTime() - fixedBeforeStartMinutes * MS_PER_MINUTE),
        step,
      });

      const outcome = await answerStep({
        runId: run.id,
        stepId: step.id,
        value: { kind: "check", optionId: "likely" },
      });

      expect(outcome).toMatchObject(
        excused ? EXCUSED : { result: { checked: true, isCorrect: false }, status: "checked" },
      );

      await expect(savedAnswers({ stepId: step.id, userId: user.id })).resolves.toMatchObject({
        attempts: excused ? 0 : 1,
      });
    },
  );

  it("excuses an arrangement of a sentence a fix changed", async () => {
    const { lesson, run, sentence, steps, user } = await languageRunFixture();

    await db
      .update(tables.sentences)
      .set({ sentence: "How much is the monthly rent?" })
      .where(eq(tables.sentences.id, sentence.id));

    await appliedFixFixture({
      changes: [
        {
          fields: [
            {
              after: "How much is the monthly rent?",
              before: sentence.sentence,
              field: "sentence",
            },
          ],
          id: sentence.id,
          model: "Sentence",
          op: "set",
        },
      ],
      unitId: lesson.id,
    });

    const step = stepOfKind(steps, "reading");

    await expect(
      answerStep({
        runId: run.id,
        stepId: step.id,
        value: { arrangedWords: ["How", "much", "is", "the", "rent?"], kind: "reading" },
      }),
    ).resolves.toMatchObject(EXCUSED);

    await expect(savedAnswers({ stepId: step.id, userId: user.id })).resolves.toStrictEqual({
      attempts: 0,
      mistakes: 0,
    });
  });

  it("excuses retired translation screens when the lesson no longer teaches their word", async () => {
    const [user, { lesson, steps, word }] = await Promise.all([
      userFixture(),
      languageLessonFixture(),
    ]);

    mockSession(user.id);
    const run = await startRun(lesson.id);
    const translation = stepOfKind(steps, "translation");

    await db
      .update(tables.steps)
      .set({ retiredAt: new Date() })
      .where(eq(tables.steps.lessonId, lesson.id));

    await db
      .delete(tables.lessonWords)
      .where(matching.lessonWords({ lessonId: lesson.id, wordId: word.id }));

    await expect(
      answerStep({
        runId: run.runId,
        stepId: translation.id,
        value: { kind: "translation", selectedOptionId: word.id },
      }),
    ).resolves.toMatchObject(EXCUSED);
  });

  it("excuses a pick on a translation screen whose lesson word a fix changed, but not after another word's fix", async () => {
    const { lesson, run, steps, word } = await languageRunFixture();
    const step = stepOfKind(steps, "translation");

    const other = foundRow(
      await db
        .insert(tables.words)
        .values({ organizationId: word.organizationId, targetLanguage: "en", word: "lease" })
        .returning(),
    );

    await db
      .insert(tables.lessonWords)
      .values({
        lessonId: lesson.id,
        model: "test",
        position: 1,
        promptVersion: "test",
        runId: "test",
        translation: "contrato",
        wordId: other.id,
      });

    const lessonWordFix = (wordId: string) =>
      appliedFixFixture({
        changes: [
          {
            fields: [{ after: "o aluguel", before: "aluguel", field: "translation" }],
            id: wordId,
            lessonId: lesson.id,
            model: "LessonWord",
            op: "set",
          },
        ],
        unit: "word",
        unitId: wordId,
      });

    const wrongPick = () =>
      answerStep({
        runId: run.id,
        stepId: step.id,
        value: { kind: "translation", selectedOptionId: crypto.randomUUID() },
      });

    await lessonWordFix(other.id);

    await expect(wrongPick()).resolves.toMatchObject({
      result: { checked: true, isCorrect: false },
      status: "checked",
    });

    await lessonWordFix(word.id);

    await expect(wrongPick()).resolves.toMatchObject(EXCUSED);
  });

  it("excuses an arrangement on a listening screen whose lesson sentence a fix changed", async () => {
    const { lesson, run, sentence, steps } = await languageRunFixture();

    await appliedFixFixture({
      changes: [
        {
          fields: [
            {
              after: "Quanto custa o aluguel?",
              before: "Quanto é o aluguel?",
              field: "translation",
            },
          ],
          id: sentence.id,
          lessonId: lesson.id,
          model: "LessonSentence",
          op: "set",
        },
      ],
      unit: "sentence",
      unitId: sentence.id,
    });

    const step = stepOfKind(steps, "listening");

    await expect(
      answerStep({
        runId: run.id,
        stepId: step.id,
        value: { arrangedWords: ["How", "much", "the", "rent?"], kind: "listening" },
      }),
    ).resolves.toMatchObject(EXCUSED);
  });

  it("finishes a run whose fixed screen was excused, and shows that screen fresh on resume", async () => {
    const { lesson, steps, user } = await setupPlayableLesson({ steps: ["check", "fillBlank"] });
    const run = await startRun(lesson.id);
    const fixed = stepOfKind(steps, "check");
    const blank = stepOfKind(steps, "fillBlank");

    await fixScreen({ content: movedKey, step: fixed });

    await expect(
      answerStep({
        runId: run.runId,
        stepId: fixed.id,
        value: { kind: "check", optionId: "likely" },
      }),
    ).resolves.toMatchObject(EXCUSED);

    const resumed = await startRun(lesson.id);
    const played = await getPlayableLibraryLesson({ lessonId: lesson.id });

    expect(resumed.runId).toBe(run.runId);
    expect(resumed.answers.map((saved) => saved.stepId)).not.toContain(fixed.id);

    const shownFixed =
      played?.status === "ready" ? played.lesson.steps.find((step) => step.id === fixed.id) : null;

    expect(shownFixed).toMatchObject({
      content: { ...movedKey, options: expect.arrayContaining(movedKey.options) },
    });

    expect(shownFixed).toHaveProperty("content.options.length", movedKey.options.length);

    await answerStep({
      runId: run.runId,
      stepId: blank.id,
      value: { kind: "fillBlank", userAnswers: playableStepContent.fillBlank.answers },
    });

    await expect(
      completeLibraryLesson({
        input: { runId: run.runId, timeZone: TIME_ZONE },
        lessonId: lesson.id,
      }),
    ).resolves.toMatchObject({
      completion: { correctCount: 1, incorrectCount: 0 },
      status: "completed",
    });

    await expect(savedAnswers({ stepId: fixed.id, userId: user.id })).resolves.toMatchObject({
      attempts: 0,
    });
  });
});
