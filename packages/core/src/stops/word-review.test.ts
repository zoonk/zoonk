import { db, eq, foundRow, matching, tables } from "@zoonk/db";
import { attemptFixture } from "@zoonk/testing/fixtures/learner";
import { libraryStepFixture } from "@zoonk/testing/fixtures/library-steps";
import { organizationFixture } from "@zoonk/testing/fixtures/orgs";
import {
  studySessionBlockFixture,
  studySessionFixture,
} from "@zoonk/testing/fixtures/study-sessions";
import { wordFixture } from "@zoonk/testing/fixtures/words";
import { MS_PER_DAY } from "@zoonk/utils/date";
import { describe, expect, it, vi } from "vitest";
import { freezeClock } from "../_test-utils/frozen-clock";
import { OWN_WORDS_KEY } from "../sessions/_utils/word-board";
import { answerStudyQuestion } from "../sessions/answer-study-question";
import { finishStudyBlock } from "../sessions/finish-study-block";
import { getStudyBlock } from "../sessions/get-study-block";
import { PATH_NOW, pathGoalFixture, pick } from "./_test-utils/path-goal";
import { toReviewPayload } from "./_utils/daily-review";
import { loadWordBoard } from "./_utils/load-word-board";
import { loadPathFacts } from "./_utils/path-facts";

const words = [
  ["casa", "house"],
  ["pan", "bread"],
  ["agua", "water"],
  ["libro", "book"],
] as const;

async function studiedWords() {
  const [{ goal, items, lessons }, org] = await Promise.all([
    pathGoalFixture({ goal: { kind: "language", language: "en", targetLanguage: "es" } }),
    organizationFixture(),
  ]);

  const { userId } = goal;
  const lessonId = pick(lessons, 0).id;
  const learnedAt = new Date(PATH_NOW.getTime() - MS_PER_DAY);
  const session = await studySessionFixture({ goalId: goal.id, userId });

  await Promise.all([
    db.update(tables.lessons).set({ targetLanguage: "es" }).where(eq(tables.lessons.id, lessonId)),
    db
      .update(tables.planItems)
      .set({ status: "done" })
      .where(eq(tables.planItems.id, pick(items, 0).id)),
    studySessionBlockFixture({
      completedAt: PATH_NOW,
      kind: "learn",
      lessonId,
      position: 0,
      sessionId: session.id,
      status: "completed",
    }),
  ]);

  await Promise.all(
    words.map(async ([word, translation], position) => {
      const { id: wordId } = await wordFixture({ organizationId: org.id, word });

      const { id: stepId } = await libraryStepFixture({
        kind: "vocabulary",
        lessonId,
        position: position + 10,
        wordId,
      });

      await Promise.all([
        db
          .insert(tables.lessonWords)
          .values({
            lessonId,
            model: "test",
            position,
            promptVersion: "test",
            runId: "test",
            translation,
            wordId,
          }),
        db
          .insert(tables.learnerWords)
          .values({ language: "es", learnedAt, text: word, userId, wordId }),
        attemptFixture({ answeredAt: learnedAt, stepId, studySessionId: session.id, userId }),
      ]);
    }),
  );

  return { goal, lessonId };
}

/** The board a Review started today would hold, null when there's none. */
async function openBoard(goalId: string) {
  const goal = foundRow(await db.query.goals.findFirst({ where: { id: goalId } }));
  const facts = await loadPathFacts({ goal, now: new Date() });
  const wordBoard = facts && (await loadWordBoard({ ...facts, goal }));

  if (!wordBoard) {
    return null;
  }

  const today = await db.query.studySessions.findFirst({
    where: { goalId, localDate: { eq: facts.today } },
  });

  const session = today ?? (await studySessionFixture({ goalId, userId: goal.userId }));

  const block = await studySessionBlockFixture({
    kind: "review",
    payload: toReviewPayload({
      capsules: [
        {
          format: "matchPairs",
          itemIds: [wordBoard.id],
          key: OWN_WORDS_KEY,
          lessonId: null,
          skillIds: [],
          title: wordBoard.question,
        },
      ],
      questions: 1,
      wordBoard,
    }),
    sessionId: session.id,
    status: "active",
  });

  const ids = { blockId: block.id, sessionId: session.id };
  const detail = await getStudyBlock(ids);
  const board = detail.status === "ready" ? detail.detail.questions[0] : null;

  if (!board?.key || !board.left || !board.right) {
    throw new Error("Expected an interactive word board");
  }

  return { board: { ...board, key: board.key, left: board.left, right: board.right }, ids };
}

async function openedBoard(goalId: string) {
  const opened = await openBoard(goalId);

  if (!opened) {
    throw new Error("Expected words for a board");
  }

  return opened;
}

describe("word meanings", () => {
  it("brings back a corrected word sooner", async () => {
    freezeClock(PATH_NOW);
    const { goal } = await studiedWords();
    const { board, ids } = await openedBoard(goal.id);
    const { left, right, key, itemId } = board;

    expect(left.map((word, index) => [word, right[key[index] ?? -1]])).toStrictEqual(
      expect.arrayContaining([...words]),
    );

    const answer = {
      matches: key,
      misses: [{ left: left.indexOf("pan"), right: right.indexOf("water") }],
    };

    const submit = () =>
      answerStudyQuestion({ ...ids, input: { answer, durationMs: 3000, itemId } });

    const results = await Promise.all([submit(), submit()]);

    expect(results.map((row) => row.status).toSorted()).toStrictEqual(["alreadyAnswered", "ready"]);

    expect(results).toContainEqual(
      expect.objectContaining({
        feedback: expect.objectContaining({ explanation: null, savedToNotebook: false }),
      }),
    );

    const reopened = await getStudyBlock(ids);

    expect(reopened).toMatchObject({
      detail: {
        questions: expect.arrayContaining([
          expect.objectContaining({ answered: expect.any(Object), itemId, key, left, right }),
        ]),
      },
    });

    const rows = await db.query.wordMeaningReviews.findMany({ where: { userId: goal.userId } });

    expect(rows).toHaveLength(4);

    for (const row of rows) {
      expect(row.dueOn).toStrictEqual(new Date(Date.UTC(2026, 9, row.meaning === "bread" ? 1 : 3)));
    }

    await expect(finishStudyBlock({ ...ids, input: {} })).resolves.toMatchObject({
      completion: { total: 1 },
    });

    vi.setSystemTime(new Date(PATH_NOW.getTime() + MS_PER_DAY));
    const retry = await openedBoard(goal.id);

    expect(retry.board.left).toHaveLength(3);
    expect(retry.board.left).toContain("pan");

    await expect(
      answerStudyQuestion({
        ...retry.ids,
        input: {
          answer: { matches: retry.board.key },
          durationMs: 2000,
          itemId: retry.board.itemId,
        },
      }),
    ).resolves.toMatchObject({ feedback: { explanation: null, isCorrect: true } });

    const updated = await db.query.wordMeaningReviews.findMany({ where: { userId: goal.userId } });

    for (const row of updated) {
      expect(row.dueOn).toStrictEqual(new Date(Date.UTC(2026, 9, row.meaning === "bread" ? 4 : 3)));
    }
  });

  it("omits words learned today and avoids matching two words to the same meaning", async () => {
    freezeClock(PATH_NOW);
    const { goal, lessonId } = await studiedWords();

    await db
      .update(tables.learnerWords)
      .set({ learnedAt: PATH_NOW })
      .where(matching.learnerWords({ text: "libro", userId: goal.userId }));

    await db
      .update(tables.lessonWords)
      .set({ translation: " House " })
      .where(matching.lessonWords({ lessonId, translation: "bread" }));

    await expect(openBoard(goal.id)).resolves.toBeNull();
  });

  it("leaves incomplete submissions open and returns every unknown word tomorrow", async () => {
    freezeClock(PATH_NOW);
    const { goal } = await studiedWords();
    const { board, ids } = await openedBoard(goal.id);
    const input = { durationMs: 1000, itemId: board.itemId };

    await expect(
      answerStudyQuestion({ ...ids, input: { ...input, answer: { matches: [0] } } }),
    ).resolves.toMatchObject({ status: "invalidItem" });

    await expect(
      answerStudyQuestion({ ...ids, input: { ...input, answer: { dontKnow: true } } }),
    ).resolves.toMatchObject({ feedback: { isCorrect: false, savedToNotebook: false } });

    await expect(
      db.$count(
        tables.wordMeaningReviews,
        matching.wordMeaningReviews({ dueOn: { eq: new Date("2026-10-01") }, userId: goal.userId }),
      ),
    ).resolves.toBe(words.length);
  });
});
