import { prisma } from "@zoonk/db";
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
import { mistakeShowing } from "../_test-utils/shown-choice";
import { getAnswerAttemptId } from "../learner/_utils/answer-once";
import { isUnaidedRecall, rateAnswer } from "../learner/answer-rating";
import { lessonRunFixture } from "../lesson-player/_test-utils/lesson-run-fixture";
import { checkLessonStep } from "../lesson-player/check-lesson-step";
import { answerMistakePractice } from "../mistakes/answer-mistake-practice";
import { getMistakePractice } from "../mistakes/get-mistake-practice";
import { answerStudyQuestion } from "./answer-study-question";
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
  const attempt = await prisma.attempt.findUniqueOrThrow({ where: { id } });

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

  return { answer: corrected(board.right), ids, itemId: item.id, userId: user.id };
}

describe("corrected matches", () => {
  it("counts a corrected slip in the review total without recording full recall", async () => {
    const { answer, ids, itemId, userId } = await reviewBoard();
    const result = await answerStudyQuestion({ ...ids, input: { answer, durationMs, itemId } });

    expect(result).toMatchObject({
      feedback: {
        explanation: "4/5 · il martedì → Tuesday · il giovedì → Thursday",
        isCorrect: true,
        savedToNotebook: false,
      },
      status: "ready",
    });

    const attempt = await prisma.attempt.findFirstOrThrow({ where: { itemId, userId } });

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

    const mistake = await prisma.mistake.findFirstOrThrow({ where: { itemId, userId } });

    expect(mistake.snapshot).toMatchObject({
      explanation: "il martedì → Tuesday · il giovedì → Thursday",
    });

    const yesterday = new Date(Date.now() - 86_400_000);

    await prisma.mistake.update({
      data: { createdAt: yesterday, missedAt: yesterday },
      where: { id: mistake.id },
    });

    const practice = await getMistakePractice({ includeAllFormats: true, timeZone: "UTC" });
    const board = practice.status === "ready" ? practice.practice[0]?.questions[0] : null;

    if (!board?.right) {
      throw new Error("Expected the original match question");
    }

    const attemptId = crypto.randomUUID();

    const input = {
      answer: corrected(board.right),
      attemptId,
      durationMs,
      itemId,
      showing: await mistakeShowing(mistake.id),
    };

    const fixed = await answerMistakePractice({ input, mistakeId: mistake.id });

    expect(fixed).toMatchObject({ feedback: { fixed: true, isCorrect: true }, status: "ready" });

    await expectCorrection(getAnswerAttemptId({ key: attemptId, questionId: mistake.id, userId }));

    await expect(
      prisma.mistake.findUniqueOrThrow({ where: { id: mistake.id } }),
    ).resolves.toMatchObject({ status: "fixed" });
  });

  it("records the corrected lesson board once and keeps its partial score on replay", async () => {
    const [user, { lesson, steps }] = await Promise.all([
      userFixture(),
      playableLessonFixture({ steps: ["check"] }),
    ]);

    const step = await prisma.step.update({
      data: { content: { pairs, question }, kind: "matchColumns" },
      where: { id: steps[0]?.id },
    });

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
