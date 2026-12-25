import { db, eq, foundRow, tables } from "@zoonk/db";
import { goalFixture } from "@zoonk/testing/fixtures/goals";
import { playableLessonFixture } from "@zoonk/testing/fixtures/playable-lessons";
import { itemFixture, skillFixture } from "@zoonk/testing/fixtures/skills";
import {
  studySessionBlockFixture,
  studySessionFixture,
} from "@zoonk/testing/fixtures/study-sessions";
import { userFixture } from "@zoonk/testing/fixtures/users";
import { describe, expect, it } from "vitest";
import { mockSession } from "../_test-utils/mock-session";
import { getAnswerAttemptId } from "../learner/_utils/answer-once";
import { isUnaidedRecall, rateAnswer } from "../learner/answer-rating";
import { lessonRunFixture } from "../lesson-player/_test-utils/lesson-run-fixture";
import { checkLessonStep } from "../lesson-player/check-lesson-step";
import { answerMistakePractice } from "../mistakes/answer-mistake-practice";
import { getMistakePractice } from "../mistakes/get-mistake-practice";
import { getShownOrder } from "./_utils/shown-order";
import { answerStudyQuestion } from "./answer-study-question";
import { toBlockPayload } from "./block-payload";
import { finishStudyBlock } from "./finish-study-block";
import { getStudyBlock } from "./get-study-block";

const pairs = [
  { left: "il lunedì", right: "Monday" },
  { left: "il martedì", right: "Tuesday" },
  { left: "il mercoledì", right: "Wednesday" },
  { left: "il giovedì", right: "Thursday" },
  { left: "il venerdì", right: "Friday" },
];

const question = "Match the days.";
const durationMs = 2000;

function corrected(right: string[]) {
  return {
    matches: pairs.map((pair) => right.indexOf(pair.right)),
    misses: [{ left: 1, right: right.indexOf("Thursday") }],
  };
}

async function expectCorrection(id: string) {
  const attempt = foundRow(await db.query.attempts.findFirst({ where: { id } }));

  expect(attempt).toMatchObject({ isCorrect: true, score: 0.8 });
  expect(rateAnswer(attempt)).toBe("hard");
  expect(isUnaidedRecall(attempt)).toBe(false);
}

async function reviewBoard() {
  const [user, skill] = await Promise.all([userFixture(), skillFixture()]);
  const goal = await goalFixture({ kind: "exam", timezone: "UTC", userId: user.id });

  const [item, session] = await Promise.all([
    itemFixture({
      content: { pairs, question, reason: "Weekdays." },
      format: "matchPairs",
      skillId: skill.id,
    }),
    studySessionFixture({ goalId: goal.id, userId: user.id }),
  ]);

  const block = await studySessionBlockFixture({
    kind: "review",
    payload: {
      capsules: [
        {
          format: "matchPairs",
          itemIds: [item.id],
          key: `match:${skill.id}`,
          lessonId: null,
          skillIds: [skill.id],
          title: "Days",
        },
      ],
      skillIds: [skill.id],
    },
    position: 0,
    sessionId: session.id,
    status: "active",
  });

  mockSession(user.id);
  const ids = { blockId: block.id, sessionId: session.id };
  const detail = await getStudyBlock(ids);
  const board = detail.status === "ready" ? detail.detail.questions[0] : null;

  if (!board?.key || !board.right) {
    throw new Error("Expected an interactive review board");
  }

  expect(board.key).toStrictEqual(corrected(board.right).matches);

  return { answer: corrected(board.right), ids, itemId: item.id, userId: user.id };
}

describe("corrected matches", () => {
  it("counts a corrected slip in the review total without recording full recall", async () => {
    const { answer, ids, itemId, userId } = await reviewBoard();
    const result = await answerStudyQuestion({ ...ids, input: { answer, durationMs, itemId } });

    expect(result).toMatchObject({
      feedback: {
        explanation: "il martedì → Tuesday · il giovedì → Thursday",
        isCorrect: true,
        savedToNotebook: false,
      },
      status: "ready",
    });

    const attempt = foundRow(await db.query.attempts.findFirst({ where: { itemId, userId } }));

    expect(attempt.evidence).toBe("guided");

    await expectCorrection(attempt.id);

    await expect(finishStudyBlock({ ...ids, input: {} })).resolves.toMatchObject({
      completion: { correct: 1, total: 1 },
    });
  });

  it("saves repeated guesses, then fixes the mistake after one slip in the notebook's own order", async () => {
    const { answer, ids, itemId, userId } = await reviewBoard();
    const guesses = { ...answer, misses: [...answer.misses, ...answer.misses] };

    const result = await answerStudyQuestion({
      ...ids,
      input: { answer: guesses, durationMs, itemId },
    });

    expect(result).toMatchObject({ feedback: { isCorrect: false, savedToNotebook: true } });

    const mistake = foundRow(await db.query.mistakes.findFirst({ where: { itemId, userId } }));

    expect(mistake.snapshot).toMatchObject({
      explanation: "il martedì → Tuesday · il giovedì → Thursday",
    });

    const yesterday = new Date(Date.now() - 86_400_000);

    await db
      .update(tables.mistakes)
      .set({ createdAt: yesterday, missedAt: yesterday })
      .where(eq(tables.mistakes.id, mistake.id));

    const practice = await getMistakePractice({ includeAllFormats: true, timeZone: "UTC" });
    const entry = practice.status === "ready" ? practice.practice[0] : null;
    const board = entry?.questions[0];

    if (!entry || !board?.right) {
      throw new Error("Expected the original match question");
    }

    expect(board.key?.some((card, row) => row === card)).toBe(false);

    const attemptId = crypto.randomUUID();

    const input = {
      answer: corrected(board.right),
      attemptId,
      durationMs,
      itemId,
      showing: entry.showing,
    };

    const fixed = await answerMistakePractice({ input, mistakeId: mistake.id });

    expect(fixed).toMatchObject({ feedback: { fixed: true, isCorrect: true }, status: "ready" });

    await expectCorrection(getAnswerAttemptId({ key: attemptId, questionId: mistake.id, userId }));

    await expect(
      db.query.mistakes.findFirst({ where: { id: mistake.id } }).then(foundRow),
    ).resolves.toMatchObject({ status: "fixed" });
  });

  it("records the corrected lesson board once and keeps its partial score on replay", async () => {
    const [user, { lesson, steps }] = await Promise.all([
      userFixture(),
      playableLessonFixture({ steps: ["check"] }),
    ]);

    const step = foundRow(
      await db
        .update(tables.steps)
        .set({ content: { pairs, question }, kind: "matchColumns" })
        .where(eq(tables.steps.id, foundRow(steps[0]).id))
        .returning(),
    );

    const run = await lessonRunFixture({ lessonId: lesson.id, userId: user.id });
    mockSession(user.id);
    const attemptId = crypto.randomUUID();

    const input = {
      answer: { kind: "matchColumns" as const, mistakes: 1, userPairs: pairs },
      attemptId,
      durationMs,
      runId: run.id,
      timeZone: "UTC",
    };

    const first = await checkLessonStep({ input, stepId: step.id });

    expect(first).toMatchObject({
      result: { isCorrect: true, savedMistake: false, score: 0.8 },
      status: "checked",
    });

    await expectCorrection(
      getAnswerAttemptId({ key: attemptId, questionId: step.id, userId: user.id }),
    );

    await expect(checkLessonStep({ input, stepId: step.id })).resolves.toMatchObject({
      result: { isCorrect: true, score: 0.8 },
    });
  });
});

describe("checkpoint match order", () => {
  it.each([true, undefined] as const)(
    "keeps the shown indexes on resume, retry and recap (separatesMatches %s)",
    async (separatesMatches) => {
      const [user, skill] = await Promise.all([userFixture(), skillFixture()]);

      const item = await itemFixture({
        content: { pairs, question, reason: "Weekdays." },
        format: "matchPairs",
        skillId: skill.id,
      });

      const session = await studySessionFixture({ userId: user.id });

      const originalOrder = (id: string) =>
        getShownOrder({ count: pairs.length, seed: `${id}:${item.id}` });

      const blockId = Array.from({ length: 50 }, () => crypto.randomUUID()).find((id) =>
        originalOrder(id).some((card, row) => card === row),
      );

      if (!blockId) {
        throw new Error("Expected a shuffle with a hint");
      }

      await studySessionBlockFixture({
        id: blockId,
        kind: "checkpoint",
        payload: toBlockPayload({
          checkpoint: {
            kind: "boss",
            mock: false,
            passMark: 1,
            rematch: false,
            timeLimitMinutes: null,
          },
          itemIds: [item.id],
          separatesMatches,
        }),
        sessionId: session.id,
        startedAt: new Date(),
        status: "active",
      });

      mockSession(user.id);
      const ids = { blockId, sessionId: session.id };
      const detail = await getStudyBlock(ids);
      const board = detail.status === "ready" ? detail.detail.questions[0] : null;

      if (!board?.right) {
        throw new Error("Expected a match question");
      }

      expect(board.key).toBeNull();

      const answer = { matches: corrected(board.right).matches };

      const stored = originalOrder(blockId).map((card) => pairs[card]?.right);
      const aligned = answer.matches.some((card, row) => card === row);

      expect(aligned).toBe(!separatesMatches);
      expect(board.right.every((label, index) => label === stored[index])).toBe(!separatesMatches);

      await expect(getStudyBlock(ids)).resolves.toMatchObject({
        detail: { questions: [{ right: board.right }] },
      });

      const input = { answer, durationMs, itemId: item.id };

      await expect(answerStudyQuestion({ ...ids, input })).resolves.toMatchObject({
        feedback: { isCorrect: true },
      });

      await expect(
        answerStudyQuestion({ ...ids, input: { ...input, answer: { dontKnow: true } } }),
      ).resolves.toMatchObject({ feedback: { isCorrect: true } });

      await expect(finishStudyBlock({ ...ids, input: { timeZone: "UTC" } })).resolves.toMatchObject(
        { completion: { checkpoint: { answers: [{ correctAnswer: answer, isCorrect: true }] } } },
      );
    },
  );
});
