import { prisma } from "@zoonk/db";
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
import { answerStudyQuestion } from "../sessions/answer-study-question";
import { finishStudyBlock } from "../sessions/finish-study-block";
import { getStudyBlock } from "../sessions/get-study-block";
import { expectSet, startedStop } from "./_test-utils/play-stop";
import { SET_NOW, pick, setGoalFixture } from "./_test-utils/set-goal";
import { getGoalNext } from "./get-goal-next";

const words = [
  ["casa", "house"],
  ["pan", "bread"],
  ["agua", "water"],
  ["libro", "book"],
] as const;

async function studiedWords() {
  const [{ goal, items, lessons }, org] = await Promise.all([
    setGoalFixture({ goal: { kind: "language", language: "en", targetLanguage: "es" } }),
    organizationFixture(),
  ]);

  const { userId } = goal;
  const lessonId = pick(lessons, 0).id;
  const learnedAt = new Date(SET_NOW.getTime() - MS_PER_DAY);
  const session = await studySessionFixture({ goalId: goal.id, userId });

  await Promise.all([
    prisma.lesson.update({ data: { targetLanguage: "es" }, where: { id: lessonId } }),
    prisma.planItem.update({ data: { status: "done" }, where: { id: pick(items, 0).id } }),
    studySessionBlockFixture({
      completedAt: SET_NOW,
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
        prisma.lessonWord.create({
          data: {
            lessonId,
            model: "test",
            position,
            promptVersion: "test",
            runId: "test",
            translation,
            wordId,
          },
        }),
        prisma.learnerWord.create({
          data: { language: "es", learnedAt, text: word, userId, wordId },
        }),
        attemptFixture({ answeredAt: learnedAt, stepId, studySessionId: session.id, userId }),
      ]);
    }),
  );

  return { goal, lessonId };
}

async function reviewDay(goalId: string) {
  const result = await getGoalNext({ goalId });
  const next = expectSet(result.status === "ready" ? result.next : undefined);

  return next;
}

async function openBoard(goalId: string, next: Awaited<ReturnType<typeof reviewDay>>) {
  const { opening } = await startedStop({
    goalId,
    setId: next.set.id,
    stopKey: next.nextKey ?? "",
  });

  if (opening.kind !== "session" || !opening.blockId) {
    throw new Error("Expected a review block");
  }

  const ids = { blockId: opening.blockId, sessionId: opening.sessionId };
  const detail = await getStudyBlock(ids);
  const board = detail.status === "ready" ? detail.detail.questions[0] : null;

  if (!board?.key || !board.left || !board.right) {
    throw new Error("Expected an interactive word board");
  }

  return { board: { ...board, key: board.key, left: board.left, right: board.right }, ids };
}

describe("word meanings", () => {
  it("offers a language Review for learned words alone and brings back a corrected word sooner", async () => {
    freezeClock();
    vi.setSystemTime(SET_NOW);
    const { goal } = await studiedWords();
    const today = await reviewDay(goal.id);

    expect(today.review).toMatchObject({ questions: 1, status: "todo" });

    const { board, ids } = await openBoard(goal.id, today);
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
        feedback: expect.objectContaining({
          explanation: "pan → bread · agua → water",
          savedToNotebook: false,
        }),
      }),
    );

    const reopened = await getStudyBlock(ids);

    expect(reopened).toMatchObject({
      detail: { questions: [{ answered: { isCorrect: false }, key, left, right }] },
    });

    const rows = await prisma.wordMeaningReview.findMany({ where: { userId: goal.userId } });

    expect(rows).toHaveLength(4);

    for (const row of rows) {
      expect(row.dueOn).toStrictEqual(new Date(Date.UTC(2026, 9, row.meaning === "bread" ? 1 : 3)));
    }

    await expect(finishStudyBlock({ ...ids, input: {} })).resolves.toMatchObject({
      completion: { total: 1 },
    });

    vi.setSystemTime(new Date(SET_NOW.getTime() + MS_PER_DAY));
    const later = await getGoalNext({ goalId: goal.id });
    const tomorrow = expectSet(later.status === "ready" ? later.next : undefined);

    expect(tomorrow.review).toMatchObject({ questions: 1, status: "later" });

    const session = await studySessionFixture({ goalId: goal.id, userId: goal.userId });

    await studySessionBlockFixture({
      completedAt: new Date(),
      kind: "learn",
      sessionId: session.id,
      status: "completed",
    });

    const retry = await openBoard(goal.id, await reviewDay(goal.id));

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

    const updated = await prisma.wordMeaningReview.findMany({ where: { userId: goal.userId } });

    for (const row of updated) {
      expect(row.dueOn).toStrictEqual(new Date(Date.UTC(2026, 9, row.meaning === "bread" ? 4 : 3)));
    }
  });

  it("omits words learned today and avoids matching two words to the same meaning", async () => {
    freezeClock();
    vi.setSystemTime(SET_NOW);
    const { goal, lessonId } = await studiedWords();

    await prisma.learnerWord.updateMany({
      data: { learnedAt: SET_NOW },
      where: { text: "libro", userId: goal.userId },
    });

    await prisma.lessonWord.updateMany({
      data: { translation: " House " },
      where: { lessonId, translation: "bread" },
    });

    const next = await reviewDay(goal.id);

    expect(next.review).toBeNull();
  });

  it("leaves incomplete submissions open and returns every unknown word tomorrow", async () => {
    freezeClock();
    vi.setSystemTime(SET_NOW);
    const { goal } = await studiedWords();
    const { board, ids } = await openBoard(goal.id, await reviewDay(goal.id));
    const input = { durationMs: 1000, itemId: board.itemId };

    await expect(
      answerStudyQuestion({ ...ids, input: { ...input, answer: { matches: [0] } } }),
    ).resolves.toMatchObject({ status: "invalidItem" });

    await expect(
      answerStudyQuestion({ ...ids, input: { ...input, answer: { dontKnow: true } } }),
    ).resolves.toMatchObject({ feedback: { isCorrect: false, savedToNotebook: false } });

    await expect(
      prisma.wordMeaningReview.count({
        where: { dueOn: new Date("2026-10-01"), userId: goal.userId },
      }),
    ).resolves.toBe(words.length);
  });
});
