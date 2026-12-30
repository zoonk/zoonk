import { randomUUID } from "node:crypto";
import { db, eq, foundRow, tables } from "@zoonk/db";
import {
  studySessionBlockFixture,
  studySessionFixture,
} from "@zoonk/testing/fixtures/study-sessions";
import { MS_PER_DAY } from "@zoonk/utils/date";
import { segmentWords } from "@zoonk/utils/string";
import { describe, expect, it } from "vitest";
import { freezeClock } from "../_test-utils/frozen-clock";
import { lessonRunFixture } from "../lesson-player/_test-utils/lesson-run-fixture";
import { type LessonStepAnswer } from "../lesson-player/contract";
import { loadLessonScreens } from "../mistakes/load-lesson-screens";
import { parsePlanSettings } from "../plans/path/plan-state";
import { lessonQuestionItem } from "../sessions/_utils/lesson-question";
import { showChoiceInBlock } from "../sessions/_utils/session-items";
import { answerBlockScreen } from "../sessions/answer-block-screen";
import { answerStudyQuestion } from "../sessions/answer-study-question";
import { type BlockScreen, type LessonQuestion, readBlockPayload } from "../sessions/block-payload";
import { finishStudyBlock } from "../sessions/finish-study-block";
import { getStudyBlock } from "../sessions/get-study-block";
import { languageBlockFixture, nounLesson } from "./_test-utils/language-block";
import { PATH_NOW, PATH_TODAY, PATH_ZONE, pick } from "./_test-utils/path-goal";
import { openedNextBlock, readNext } from "./_test-utils/play-stop";

const LESSONS = [
  nounLesson(["rent", "aluguel"]),
  nounLesson(["desk", "armário"]),
  nounLesson(["lamp", "abajur"]),
  nounLesson(["chair", "assento"]),
  nounLesson(["clock", "relógio"]),
  nounLesson(["shelf", "estante"]),
];

const YESTERDAY = new Date(PATH_NOW.getTime() - MS_PER_DAY);

/** A learner who finished these lessons yesterday and one more today. */
async function studiedLanguage(contents: typeof LESSONS) {
  const fixture = await languageBlockFixture({ contents, ends: contents.map(() => "done") });
  const { goal, lessons } = fixture;
  const { userId } = goal;
  const session = await studySessionFixture({ goalId: goal.id, userId });
  const finished = lessons.slice(0, contents.length);

  const taught = await db.query.lessonWords.findMany({
    where: { lessonId: { in: finished.map(({ id }) => id) } },
    with: { word: true },
  });

  await Promise.all([
    db
      .insert(tables.learnerWords)
      .values(
        taught.map(({ word }) => ({
          dueOn: PATH_TODAY,
          language: "en",
          learnedAt: YESTERDAY,
          text: word.word,
          userId,
          wordId: word.id,
        })),
      ),
    ...finished.map(({ id }) =>
      lessonRunFixture({ endedAt: YESTERDAY, lessonId: id, startedAt: YESTERDAY, userId }),
    ),
    studySessionBlockFixture({
      completedAt: PATH_NOW,
      finishedOn: PATH_TODAY,
      kind: "learn",
      lessonId: pick(lessons, 0).id,
      sessionId: session.id,
      status: "completed",
    }),
  ]);

  return fixture;
}

function rightAnswer({ builds, lesson: { step } }: BlockScreen): LessonStepAnswer {
  if (step.kind === "spokenAnswer") {
    return builds
      ? { arrangedWords: segmentWords(step.content.targetText), kind: "reading" }
      : { kind: "spokenAnswer", text: step.content.targetText };
  }

  if (step.kind === "typedAnswer") {
    return { kind: "typedAnswer", text: step.content.sampleAnswer };
  }

  const { sentence, word } = "exercise" in step ? step.exercise : {};

  return step.kind === "reading"
    ? { arrangedWords: segmentWords(sentence?.sentence ?? ""), kind: "reading" }
    : { kind: "translation", selectedOptionId: word?.id ?? "" };
}

function must<T>(value: T | undefined): T {
  if (value === undefined) {
    throw new Error("Expected the block to hold it");
  }

  return value;
}

function pickOption({
  blockId,
  question,
  right,
}: {
  blockId: string;
  question: LessonQuestion;
  right: boolean;
}) {
  const shown = showChoiceInBlock({ blockId, item: lessonQuestionItem(question) });

  return {
    selectedIndex:
      shown.format === "multipleChoice"
        ? shown.content.options.findIndex((option) => option.isCorrect === right)
        : -1,
  };
}

/** A Review whose first screens are a line to write that no model has checks left for today. */
async function reviewNobodyCanCheck({ screens: count }: { screens: number }) {
  const { goal, lessons } = await studiedLanguage(LESSONS);
  const { userId } = goal;
  const { ids, screens } = await openedNextBlock(goal.id);

  const { id: stepId } = foundRow(
    await db.query.steps.findFirst({
      where: { kind: "typedAnswer", lessonId: pick(lessons, 0).id },
    }),
  );

  const written = must((await loadLessonScreens({ stepIds: [stepId], userId })).get(stepId));
  const unchecked = screens.slice(0, count).map(({ itemId }) => ({ ...written, itemId }));
  const rest = screens.slice(count);

  const block = foundRow(
    await db.query.studySessionBlocks.findFirst({ where: { id: ids.blockId } }),
  );

  await Promise.all([
    db
      .update(tables.studySessionBlocks)
      .set({ payload: { ...readBlockPayload(block), screens: [...unchecked, ...rest] } })
      .where(eq(tables.studySessionBlocks.id, ids.blockId)),
    db
      .insert(tables.modelGrades)
      .values(Array.from({ length: 5 }, () => ({ questionId: stepId, userId }))),
  ]);

  const send = (itemId: string, answer: LessonStepAnswer) =>
    answerBlockScreen({ ...ids, input: { answer, durationMs: 4000, itemId, timeZone: PATH_ZONE } });

  return { goal, ids, rest, send, unchecked };
}

describe("a language Review", () => {
  it("plays ten screens that bring words back, and asks ten questions in an app that can't show them", async () => {
    freezeClock(PATH_NOW);
    const { goal } = await studiedLanguage(LESSONS);
    const { ids, lessonQuestions, review, screens } = await openedNextBlock(goal.id);

    expect(review).toMatchObject({ kind: "review", questions: 10, status: "todo" });
    expect(lessonQuestions).toHaveLength(10);
    expect(screens.map(({ itemId }) => itemId)).toStrictEqual(lessonQuestions.map(({ id }) => id));

    const kinds = screens.map(({ builds, lesson }) => (builds ? "reading" : lesson.step.kind));

    expect(kinds.filter((kind, index) => kind === kinds[index - 1])).toStrictEqual([]);

    const [first, asked, ...rest] = lessonQuestions;

    const answer = (itemId: string, given: LessonStepAnswer | { dontKnow: true }) =>
      answerBlockScreen({
        ...ids,
        input: { answer: given, durationMs: 4000, itemId, timeZone: PATH_ZONE },
      });

    await expect(answer(first?.id ?? "", { dontKnow: true })).resolves.toMatchObject({
      result: { isCorrect: false, savedMistake: true },
    });

    await expect(
      answerStudyQuestion({
        ...ids,
        input: {
          answer: pickOption({ blockId: ids.blockId, question: must(asked), right: true }),
          durationMs: 4000,
          itemId: must(asked).id,
        },
      }),
    ).resolves.toMatchObject({ feedback: { isCorrect: true } });

    for (const { id } of rest) {
      const screen = must(screens.find(({ itemId }) => itemId === id));

      // oxlint-disable-next-line no-await-in-loop -- One answer at a time, as a learner gives them.
      await expect(answer(id, rightAnswer(screen))).resolves.toMatchObject({
        result: { isCorrect: true },
      });
    }

    const reopened = await getStudyBlock(ids);

    expect(
      reopened.status === "ready" &&
        reopened.detail.questions.map(({ answered }) => answered?.isCorrect),
    ).toStrictEqual(lessonQuestions.map((_, index) => index > 0));

    await expect(finishStudyBlock({ ...ids, input: {} })).resolves.toMatchObject({
      completion: { correct: 9, total: 10 },
    });
  });

  it("brings the words of a line the learner looked at back tomorrow, even when they build it right", async () => {
    freezeClock(PATH_NOW);
    const { goal } = await studiedLanguage(LESSONS);
    const { ids, screens } = await openedNextBlock(goal.id);
    const covered = screens.filter(({ lesson }) => lesson.step.kind === "spokenAnswer").slice(0, 2);

    for (const [index, { itemId, lesson }] of covered.entries()) {
      // oxlint-disable-next-line no-await-in-loop -- One answer at a time, as a learner gives them.
      await answerBlockScreen({
        ...ids,
        input: {
          answer: rightAnswer({ builds: true, itemId, lesson, skillId: "" }),
          durationMs: 4000,
          itemId,
          timeZone: PATH_ZONE,
          usedHelp: index === 0,
        },
      });
    }

    const moved = await db.query.learnerWords.findMany({
      where: { recalledOn: { eq: PATH_TODAY }, userId: goal.userId },
    });

    const daysUntilDue = covered.map(({ lesson: { step } }) =>
      moved
        .filter(
          ({ text }) =>
            step.kind === "spokenAnswer" && step.content.targetText.toLowerCase().includes(text),
        )
        .map(({ dueOn }) => ((dueOn?.getTime() ?? 0) - PATH_TODAY.getTime()) / MS_PER_DAY),
    );

    expect(daysUntilDue).toStrictEqual([[1], [3]]);
  });

  it("saves nothing for an answer nobody could check, and goes on to the end", async () => {
    freezeClock(PATH_NOW);
    const { goal, ids, rest, send, unchecked } = await reviewNobodyCanCheck({ screens: 1 });
    const { userId } = goal;
    const { itemId } = must(unchecked[0]);

    const words = () =>
      db.query.learnerWords.findMany({ orderBy: { id: "asc" }, where: { userId } });

    const before = await words();

    await expect(
      send(itemId, { kind: "typedAnswer", text: "Something else entirely" }),
    ).resolves.toMatchObject({ result: { checked: false, savedMistake: false } });

    await expect(words()).resolves.toStrictEqual(before);

    await expect(db.$count(tables.mistakes, eq(tables.mistakes.userId, userId))).resolves.toBe(0);

    for (const screen of rest) {
      // oxlint-disable-next-line no-await-in-loop -- One answer at a time, as a learner gives them.
      await send(screen.itemId, rightAnswer(screen));
    }

    await expect(finishStudyBlock({ ...ids, input: {} })).resolves.toMatchObject({
      completion: { correct: 9, total: 9 },
    });
  });

  it("ends without a verdict or a reward when nobody could check any of its answers", async () => {
    freezeClock(PATH_NOW);
    const { goal, ids, send, unchecked } = await reviewNobodyCanCheck({ screens: 10 });

    for (const { itemId } of unchecked) {
      // oxlint-disable-next-line no-await-in-loop -- One answer at a time, as a learner gives them.
      await expect(
        send(itemId, { kind: "typedAnswer", text: "Something else entirely" }),
      ).resolves.toMatchObject({ result: { checked: false } });
    }

    await expect(finishStudyBlock({ ...ids, input: {} })).resolves.toMatchObject({
      completion: { brainPower: 0, correct: 0, total: 0 },
      status: "ready",
    });

    await expect(readNext(goal.id)).resolves.toMatchObject({
      nextKey: expect.stringMatching(/^lesson:/u),
      review: null,
    });
  });

  it("asks nothing more of a learner who had an easier round today", async () => {
    freezeClock(PATH_NOW);
    const { goal, plan } = await studiedLanguage(LESSONS);
    const easyRound = { id: randomUUID(), title: "Renting a flat" };

    const session = foundRow(
      await db.query.studySessions.findFirst({ where: { goalId: goal.id } }),
    );

    await expect(readNext(goal.id)).resolves.toMatchObject({ review: { questions: 10 } });

    await Promise.all([
      db
        .update(tables.plans)
        .set({ settings: { ...parsePlanSettings(plan.settings), easyRound } })
        .where(eq(tables.plans.id, plan.id)),
      studySessionBlockFixture({
        completedAt: PATH_NOW,
        finishedOn: PATH_TODAY,
        kind: "review",
        payload: { easyRoundId: easyRound.id },
        sessionId: session.id,
        status: "completed",
      }),
    ]);

    await expect(readNext(goal.id)).resolves.toMatchObject({ review: null });
  });

  it("waits while the lessons can't fill it", async () => {
    freezeClock(PATH_NOW);
    const { goal } = await studiedLanguage(LESSONS.slice(0, 2));

    await expect(readNext(goal.id)).resolves.toMatchObject({ review: null });
  });
});
