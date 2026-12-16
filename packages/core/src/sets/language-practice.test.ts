import { prisma } from "@zoonk/db";
import { describe, expect, it, vi } from "vitest";
import { freezeClock } from "../_test-utils/frozen-clock";
import { sameLanguageLessonDraft } from "../library/language/_test-utils/language-lesson-draft";
import { getMistakePractice } from "../mistakes/get-mistake-practice";
import { lessonQuestionItem } from "../sessions/_utils/lesson-question";
import { showChoiceInBlock } from "../sessions/_utils/session-items";
import { answerStudyQuestion } from "../sessions/answer-study-question";
import { type LessonQuestion, readBlockPayload } from "../sessions/block-payload";
import { finishStudyBlock } from "../sessions/finish-study-block";
import { getStudyBlock } from "../sessions/get-study-block";
import { languageSetFixture, nounLesson } from "./_test-utils/language-set";
import { expectSet, startedStop } from "./_test-utils/play-stop";
import { SET_NOW } from "./_test-utils/set-goal";
import { getGoalNext } from "./get-goal-next";
import { startStop } from "./start-stop";

const RENT = nounLesson(["rent", "aluguel"]);
const DESK = nounLesson(["desk", "armário"]);
const LAMP = nounLesson(["lamp", "abajur"]);

function setClock() {
  freezeClock();
  vi.setSystemTime(SET_NOW);
}

async function readNext(goalId: string) {
  const result = await getGoalNext({ goalId });
  return expectSet(result.status === "ready" ? result.next : undefined);
}

async function startPractice(goalId: string) {
  const { nextKey } = await readNext(goalId);
  const started = await startedStop({ goalId, stopKey: nextKey ?? "" });
  const { opening, stop } = started;

  if (opening.kind !== "session" || !opening.blockId) {
    throw new Error(`Expected a practice, got ${JSON.stringify(opening)}`);
  }

  const ids = { blockId: opening.blockId, sessionId: opening.sessionId };
  const read = await getStudyBlock(ids);

  if (read.status !== "ready") {
    throw new Error("Expected the practice to open");
  }

  const payload = readBlockPayload(
    await prisma.studySessionBlock.findUniqueOrThrow({ where: { id: ids.blockId } }),
  );

  return {
    asked: payload.lessonQuestions ?? [],
    ids,
    payload,
    questions: read.detail.questions,
    stop,
  };
}

function pickOption(question: LessonQuestion, blockId: string, right: boolean) {
  const shown = showChoiceInBlock({ blockId, item: lessonQuestionItem(question) });

  return {
    selectedIndex:
      shown.format === "multipleChoice"
        ? shown.content.options.findIndex((option) => option.isCorrect === right)
        : -1,
  };
}

describe("a language block's practice", () => {
  it("asks the block's own words and sentences, keeps each miss for later and closes the block", async () => {
    setClock();

    const { goal, lessons } = await languageSetFixture({
      contents: [RENT, DESK, LAMP],
      ends: ["done", "done", "done"],
    });

    const { asked, ids, payload, questions, stop } = await startPractice(goal.id);

    expect(stop).toMatchObject({ kind: "practice", questions: 6, status: "active" });
    expect(questions).toHaveLength(6);
    expect(questions.every((question) => question.capsuleKey === "wordMeanings")).toBe(true);

    const steps = await prisma.step.findMany({
      where: { id: { in: asked.map((question) => question.stepId) } },
    });

    expect(new Set(steps.map((step) => step.lessonId))).toStrictEqual(
      new Set(lessons.slice(0, 3).map((lesson) => lesson.id)),
    );

    const [board] = questions;

    if (!board?.key || !board.left || !board.right) {
      throw new Error("Expected a match board first");
    }

    await expect(
      answerStudyQuestion({
        ...ids,
        input: {
          answer: { matches: board.key, misses: [{ left: 0, right: board.key[1] ?? 0 }] },
          durationMs: 9000,
          itemId: board.itemId,
        },
      }),
    ).resolves.toMatchObject({ status: "ready" });

    // Only the missed word gets a date: a right match minutes after the lesson proves nothing yet.
    await expect(
      prisma.wordMeaningReview.findMany({ where: { userId: goal.userId } }),
    ).resolves.toMatchObject([
      { dueOn: new Date("2026-10-01"), stage: 0, wordId: payload.wordBoard?.pairs[0]?.wordId },
    ]);

    const sentence = asked.find((question) => question.source?.format === "listening") ?? asked[0];

    for (const question of asked) {
      const right = question !== sentence;

      // oxlint-disable-next-line no-await-in-loop -- One answer at a time, as a learner gives them.
      await expect(
        answerStudyQuestion({
          ...ids,
          input: {
            answer: pickOption(question, ids.blockId, right),
            durationMs: 4000,
            itemId: question.id,
          },
        }),
      ).resolves.toMatchObject({ feedback: { isCorrect: right, savedToNotebook: !right } });
    }

    const notebook = await getMistakePractice({ includeAllFormats: true, timeZone: "UTC" });

    expect(notebook).toMatchObject({
      practice: [{ lesson: { step: { id: sentence?.stepId } }, questions: [] }],
      status: "ready",
    });

    await expect(readNext(goal.id)).resolves.toMatchObject({
      set: {
        stops: expect.arrayContaining([
          expect.objectContaining({ answeredShare: 1, kind: "practice" }),
        ]),
      },
    });

    const reopened = await getStudyBlock(ids);

    expect(
      reopened.status === "ready" &&
        reopened.detail.questions.map(({ answered }) => answered?.isCorrect),
    ).toStrictEqual([board, ...asked].map((question) => question !== sentence));

    await expect(finishStudyBlock({ ...ids, input: {} })).resolves.toMatchObject({
      completion: { total: 6 },
    });

    await expect(readNext(goal.id)).resolves.not.toMatchObject({ set: { id: stop.key } });

    await expect(
      prisma.goalSet.count({ where: { finishedAt: null, goalId: goal.id } }),
    ).resolves.toBe(1);
  });

  it("asks only about studied lessons, else about the ones planned", async () => {
    setClock();

    const contents = [RENT, DESK, LAMP];

    const [studied, skipped] = [
      await languageSetFixture({ contents, ends: ["skipped", "done", "skipped"] }).then(
        async ({ goal, lessons }) => ({ ...(await startPractice(goal.id)), lessons }),
      ),
      await languageSetFixture({ contents, ends: ["skipped", "skipped", "skipped"] }).then(
        ({ goal }) => startPractice(goal.id),
      ),
    ];

    const steps = await prisma.step.findMany({
      where: { id: { in: studied.asked.map((question) => question.stepId) } },
    });

    expect(studied.questions.length).toBeGreaterThanOrEqual(5);

    expect(new Set(steps.map((step) => step.lessonId))).toStrictEqual(
      new Set([studied.lessons[1]?.id]),
    );

    expect(skipped.questions).toHaveLength(6);
  });

  it("falls back to the lessons studied before a block that holds nothing to ask, and passes over one with none", async () => {
    setClock();

    const earlier = await languageSetFixture({
      contents: [null, null, null, RENT],
      ends: ["done", "done", "done"],
    });

    await prisma.planItem.updateMany({
      data: { status: "done" },
      where: { lessonId: earlier.lessons[3]?.id },
    });

    await expect(startPractice(earlier.goal.id)).resolves.toMatchObject({
      payload: { wordBoard: expect.any(Object) },
    });

    const empty = await languageSetFixture({
      contents: [null, null, null],
      ends: ["skipped", "skipped", "skipped"],
    });

    const { nextKey, set } = await readNext(empty.goal.id);

    await expect(
      startStop({ goalId: empty.goal.id, setId: set.id, stopKey: nextKey ?? "" }),
    ).resolves.toMatchObject({
      next: { nextKey: expect.stringMatching(/^lesson:/u) },
      status: "changed",
    });
  });

  it("takes the Trickster's place, whose bank questions a language never has", async () => {
    setClock();

    const { goal } = await languageSetFixture({
      before: 2,
      contents: [RENT, DESK, LAMP],
      ends: ["done", "done", "done"],
    });

    await expect(readNext(goal.id)).resolves.toMatchObject({
      set: { stops: expect.arrayContaining([expect.objectContaining({ kind: "practice" })]) },
    });

    await expect(startPractice(goal.id)).resolves.toMatchObject({ questions: { length: 6 } });
  });

  it("asks a learner of their own language for words by definition, never a sentence that answers itself", async () => {
    setClock();

    const { goal } = await languageSetFixture({
      contents: [sameLanguageLessonDraft(), null, null],
      ends: ["done", "done", "done"],
      language: "en",
    });

    const { asked, payload } = await startPractice(goal.id);

    expect(asked.map((question) => question.source?.format)).toStrictEqual([
      "fillBlank",
      "translation",
      "translation",
    ]);

    expect(payload.wordBoard).toBeUndefined();
  });

  it("still takes an answer after the lesson's screen was replaced and deleted", async () => {
    setClock();

    const { goal } = await languageSetFixture({ contents: [RENT], ends: ["done", "done", "done"] });
    const { asked, ids } = await startPractice(goal.id);
    const [question] = asked;

    if (!question) {
      throw new Error("Expected a question");
    }

    await prisma.step.delete({ where: { id: question.stepId } });

    await expect(
      answerStudyQuestion({
        ...ids,
        input: {
          answer: pickOption(question, ids.blockId, false),
          durationMs: 4000,
          itemId: question.id,
        },
      }),
    ).resolves.toMatchObject({ feedback: { isCorrect: false, savedToNotebook: false } });
  });
});
