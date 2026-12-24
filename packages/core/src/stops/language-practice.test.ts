import { found, prisma } from "@zoonk/db";
import { assert, describe, expect, it, vi } from "vitest";
import { freezeClock } from "../_test-utils/frozen-clock";
import { sameLanguageLessonDraft } from "../library/language/_test-utils/language-lesson-draft";
import { getMistakePractice } from "../mistakes/get-mistake-practice";
import { lessonQuestionItem } from "../sessions/_utils/lesson-question";
import { showChoiceInBlock } from "../sessions/_utils/session-items";
import { answerStudyQuestion } from "../sessions/answer-study-question";
import { type LessonQuestion, readBlockPayload } from "../sessions/block-payload";
import { finishStudyBlock } from "../sessions/finish-study-block";
import { getStudyBlock } from "../sessions/get-study-block";
import { languageBlockFixture, nounLesson } from "./_test-utils/language-block";
import { PATH_NOW } from "./_test-utils/path-goal";
import { readNext, startedStop } from "./_test-utils/play-stop";
import { startStop } from "./start-stop";

const RENT = nounLesson(["rent", "aluguel"]);
const DESK = nounLesson(["desk", "armário"]);
const LAMP = nounLesson(["lamp", "abajur"]);

function setClock() {
  freezeClock();
  vi.setSystemTime(PATH_NOW);
}

async function startPractice(goalId: string) {
  const { block } = await readNext(goalId);
  const started = await startedStop({ goalId, stopKey: block.stops.at(-1)?.key ?? "" });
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
    await prisma.orm.public.StudySessionBlock.where({ id: ids.blockId }).firstOrThrow(),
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

    const { goal, lessons } = await languageBlockFixture({
      contents: [RENT, DESK, LAMP],
      ends: ["done", "done", "done"],
    });

    const { asked, ids, payload, questions, stop } = await startPractice(goal.id);

    expect(stop).toMatchObject({ kind: "practice", questions: 6, status: "active" });
    expect(questions).toHaveLength(6);
    expect(questions.every((question) => question.capsuleKey === "wordMeanings")).toBe(true);

    const steps = await prisma.orm.public.Step.where((row) =>
      row.id.in(asked.map((question) => question.stepId)),
    ).all();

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
      prisma.orm.public.WordMeaningReview.where({ userId: goal.userId }).all(),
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
      block: {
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

    await expect(readNext(goal.id)).resolves.toMatchObject({ nextKey: `lesson:${lessons[3]?.id}` });
  });

  it("asks only about studied lessons, else about the ones planned", async () => {
    setClock();

    const contents = [RENT, DESK, LAMP];

    const [studied, early] = [
      await languageBlockFixture({ contents, ends: ["skipped", "done", "skipped"] }).then(
        async ({ goal, lessons }) => ({ ...(await startPractice(goal.id)), lessons }),
      ),
      await languageBlockFixture({ contents, ends: [] }).then(({ goal }) => startPractice(goal.id)),
    ];

    const steps = await prisma.orm.public.Step.where((row) =>
      row.id.in(studied.asked.map((question) => question.stepId)),
    ).all();

    expect(studied.questions.length).toBeGreaterThanOrEqual(5);

    expect(new Set(steps.map((step) => step.lessonId))).toStrictEqual(
      new Set([studied.lessons[1]?.id]),
    );

    expect(early.questions).toHaveLength(6);
  });

  it("falls back to the lessons studied before a block that holds nothing to ask, and stays due with none", async () => {
    setClock();

    const earlier = await languageBlockFixture({
      contents: [null, null, null, RENT],
      ends: ["done", "done", "done"],
    });

    assert(earlier.lessons[3]);

    await prisma.orm.public.PlanItem.where({ lessonId: earlier.lessons[3].id }).updateAndCount({
      status: "done",
    });

    await expect(startPractice(earlier.goal.id)).resolves.toMatchObject({
      payload: { wordBoard: expect.any(Object) },
    });

    const empty = await languageBlockFixture({
      contents: [null, null, null],
      ends: ["done", "done", "done"],
    });

    const { nextKey } = await readNext(empty.goal.id);

    await expect(
      startStop({ goalId: empty.goal.id, stopKey: nextKey ?? "" }),
    ).resolves.toStrictEqual({ status: "questionsNeeded" });

    await expect(readNext(empty.goal.id)).resolves.toMatchObject({ nextKey });
  });

  it("asks a learner of their own language for words by definition, never a sentence that answers itself", async () => {
    setClock();

    const { goal } = await languageBlockFixture({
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

    const { goal } = await languageBlockFixture({
      contents: [RENT],
      ends: ["done", "done", "done"],
    });

    const { asked, ids } = await startPractice(goal.id);
    const [question] = asked;

    if (!question) {
      throw new Error("Expected a question");
    }

    await found(prisma.orm.public.Step.where({ id: question.stepId }).deleteAll());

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
