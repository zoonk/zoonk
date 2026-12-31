import { randomUUID } from "node:crypto";
import { db, foundRow } from "@zoonk/db";
import { mistakeFixture } from "@zoonk/testing/fixtures/learner";
import { languageLessonFixture } from "@zoonk/testing/fixtures/playable-lessons";
import { userFixture } from "@zoonk/testing/fixtures/users";
import { MS_PER_DAY, toUTCMidnight } from "@zoonk/utils/date";
import { describe, expect, it } from "vitest";
import { freezeClock } from "../../_test-utils/frozen-clock";
import { mockSession } from "../../_test-utils/mock-session";
import { stepOfKind } from "../../lesson-player/_test-utils/playable-lesson-setup";
import { startRun } from "../../lesson-player/_test-utils/start-run";
import { checkLessonStep } from "../../lesson-player/check-lesson-step";
import { completeLibraryLesson } from "../../lesson-player/complete-library-lesson";
import { type LessonStepAnswer } from "../../lesson-player/contract";
import { getLessonVisit } from "../../lesson-player/get-lesson-progress";

const NOW = new Date("2026-03-10T15:00:00Z");
const TOMORROW = new Date(NOW.getTime() + MS_PER_DAY);

const day = (count: number) => toUTCMidnight(new Date(NOW.getTime() + count * MS_PER_DAY));
const tiles = (line: string) => ({ arrangedWords: line.split(" ") });

type Taught = Awaited<ReturnType<typeof languageLessonFixture>>;

const RIGHT: LessonStepAnswer = { ...tiles("How much is the rent?"), kind: "reading" };
const WITHOUT_THE_WORD: LessonStepAnswer = { ...tiles("How much is the bill?"), kind: "reading" };

function check(input: {
  answer: LessonStepAnswer;
  attemptId?: string;
  runId: string;
  stepId: string;
}) {
  const { stepId, ...sent } = input;
  return checkLessonStep({ input: { ...sent, durationMs: 4000, timeZone: "UTC" }, stepId });
}

async function finish({ lesson, steps, word }: Taught) {
  const { runId } = await startRun(lesson.id);

  await check({
    answer: { kind: "translation", selectedOptionId: word.id },
    runId,
    stepId: stepOfKind(steps, "translation").id,
  });

  await check({ answer: RIGHT, runId, stepId: stepOfKind(steps, "reading").id });

  await check({
    answer: { ...tiles("Quanto é o aluguel?"), kind: "listening" },
    runId,
    stepId: stepOfKind(steps, "listening").id,
  });

  return completeLibraryLesson({ input: { runId, timeZone: "UTC" }, lessonId: lesson.id });
}

async function finishedLesson() {
  freezeClock(NOW);

  const [learner, taught, next] = await Promise.all([
    userFixture(),
    languageLessonFixture(),
    languageLessonFixture({
      sentenceText: "Where is the key?",
      sentenceTranslation: "Onde está a chave?",
      wordText: "key",
      wordTranslation: "chave",
    }),
  ]);

  mockSession(learner.id);
  await finish(taught);

  const readWord = () =>
    db.query.learnerWords
      .findFirst({
        columns: { dueOn: true, recalledOn: true, stage: true },
        where: { userId: learner.id, wordId: taught.word.id },
      })
      .then(foundRow);

  return { learner, next, readWord, taught };
}

async function openNext(lessonId: string) {
  const { openers = [] } = await getLessonVisit({ lessonId });
  return openers;
}

describe("the words that open a language lesson", () => {
  it("brings yesterday's word back once, without changing either lesson's result", async () => {
    const { learner, next, readWord, taught } = await finishedLesson();

    freezeClock(TOMORROW);
    const [opener, ...others] = await openNext(next.lesson.id);

    expect(others).toStrictEqual([]);

    expect(opener).toMatchObject({
      exercise: {
        readingPromptWords: [{ translation: null, word: "Quanto é o aluguel?" }],
        sentence: { sentence: "How much is the rent?" },
      },
      kind: "reading",
    });

    const mistake = await mistakeFixture({
      createdAt: NOW,
      skillId: null,
      stepId: opener?.id ?? "",
      userId: learner.id,
    });

    const { runId } = await startRun(next.lesson.id);
    const sent = { answer: RIGHT, attemptId: randomUUID(), runId, stepId: opener?.id ?? "" };

    await expect(Promise.all([check(sent), check(sent)])).resolves.toMatchObject([
      { result: { isCorrect: true }, status: "checked" },
      { result: { isCorrect: true }, status: "checked" },
    ]);

    await expect(readWord()).resolves.toStrictEqual({
      dueOn: day(4),
      recalledOn: day(1),
      stage: 1,
    });

    await expect(openNext(next.lesson.id)).resolves.toStrictEqual([]);

    await expect(db.query.mistakes.findFirst({ where: { id: mistake.id } })).resolves.toMatchObject(
      { status: "fixed" },
    );

    await startRun(taught.lesson.id);
    const replayed = await getLessonVisit({ lessonId: taught.lesson.id });

    expect(replayed.resume).toStrictEqual([]);

    await expect(
      completeLibraryLesson({ input: { runId, timeZone: "UTC" }, lessonId: next.lesson.id }),
    ).resolves.toStrictEqual({ status: "invalid" });
  });

  it("goes on from the lesson finished earlier the same day, which moves no word", async () => {
    const { next, readWord } = await finishedLesson();
    const [opener, ...others] = await openNext(next.lesson.id);

    expect(others).toStrictEqual([]);
    expect(opener).toMatchObject({ exercise: { sentence: { sentence: "How much is the rent?" } } });

    const { runId } = await startRun(next.lesson.id);

    await expect(
      check({ answer: WITHOUT_THE_WORD, runId, stepId: opener?.id ?? "" }),
    ).resolves.toMatchObject({ result: { isCorrect: false } });

    await expect(readWord()).resolves.toStrictEqual({ dueOn: day(1), recalledOn: null, stage: 0 });
    await expect(openNext(next.lesson.id)).resolves.toStrictEqual([]);
  });

  it("brings a missed word back the next day, whatever else the day held", async () => {
    const { next, readWord } = await finishedLesson();
    freezeClock(TOMORROW);

    const [opener] = await openNext(next.lesson.id);
    const { runId } = await startRun(next.lesson.id);
    const stepId = opener?.id ?? "";

    await check({ answer: WITHOUT_THE_WORD, runId, stepId });
    await check({ answer: RIGHT, runId, stepId });

    await expect(readWord()).resolves.toStrictEqual({
      dueOn: day(2),
      recalledOn: day(1),
      stage: 0,
    });
  });

  it("refuses a screen of a lesson the learner never finished", async () => {
    const { next, taught } = await finishedLesson();
    const { runId } = await startRun(taught.lesson.id);
    const stepId = stepOfKind(next.steps, "reading").id;

    await expect(
      check({ answer: { ...tiles("Where is the key?"), kind: "reading" }, runId, stepId }),
    ).resolves.toStrictEqual({ status: "notFound" });
  });
});
