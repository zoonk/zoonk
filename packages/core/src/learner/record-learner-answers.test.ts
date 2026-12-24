import { prisma } from "@zoonk/db";
import { learnerSkillFixture, mistakeFixture } from "@zoonk/testing/fixtures/learner";
import { choiceItemContent, itemFixture, skillFixture } from "@zoonk/testing/fixtures/skills";
import { userFixture } from "@zoonk/testing/fixtures/users";
import { describe, expect, it } from "vitest";
import { recordLearnerAnswers } from "./_test-utils/record-answers";
import { type LearnerAnswer } from "./record-learner-answer";

const TIME_ZONE = "America/Sao_Paulo";
const DAY_MS = 86_400_000;
const HAND_IN = new Date("2026-09-10T15:00:00Z");

type Shared = Awaited<ReturnType<typeof setupContent>>;

async function setupContent() {
  const skills = await Promise.all([skillFixture(), skillFixture(), skillFixture()]);

  const items = await Promise.all(
    [0, 1, 2, 0, 1, 2].map((skill) =>
      itemFixture({ content: choiceItemContent(), skillId: skills[skill]?.id ?? "" }),
    ),
  );

  return { items, skills };
}

/** A learner with memory on one skill and two notebook entries from two days before. */
async function setupLearner({ items, skills }: Shared) {
  const user = await userFixture();
  const missed = new Date(HAND_IN.getTime() - 2 * DAY_MS);

  await Promise.all([
    learnerSkillFixture({
      due: missed,
      lastReviewedAt: new Date(missed.getTime() - 3 * DAY_MS),
      reps: 3,
      skillId: skills[0]?.id ?? "",
      stability: 4,
      state: "learning",
      userId: user.id,
    }),
    mistakeFixture({
      createdAt: missed,
      itemId: items[0]?.id ?? null,
      skillId: skills[0]?.id ?? null,
      snapshot: { answer: "Wrong", question: "Question 0" },
      userId: user.id,
    }),
    mistakeFixture({
      createdAt: missed,
      itemId: items[1]?.id ?? null,
      skillId: skills[1]?.id ?? null,
      snapshot: { answer: "Wrong", question: "Question 1" },
      userId: user.id,
    }),
  ]);

  return user.id;
}

/** Right, wrong, unanswered and diagnostic answers, several in a row on one skill. */
function paper({ items }: Shared, userId: string): LearnerAnswer[] {
  const plan = [
    { correct: true, item: 0 },
    { correct: false, item: 1 },
    { correct: false, durationMs: 900, item: 3 },
    { correct: true, item: 2 },
    { correct: false, diagnostic: true, item: 4 },
    { correct: false, durationMs: 120_000, item: 5 },
    { correct: true, item: 3 },
    { correct: false, dontKnow: true, item: 2 },
    { correct: false, item: 0 },
    { correct: true, diagnostic: true, item: 1 },
  ];

  return plan.map((question, index): LearnerAnswer => {
    const item = items[question.item];

    const snapshot = {
      answer: "Wrong",
      correctAnswer: "Right",
      question: `Question ${question.item}`,
    };

    return {
      answer: question.dontKnow ? { dontKnow: true } : { selectedIndex: question.correct ? 0 : 1 },
      answeredAt: new Date(HAND_IN.getTime() + index * 60_000),
      graded: { durationMs: question.durationMs ?? 20_000, isCorrect: question.correct },
      itemId: item?.id ?? null,
      language: "en",
      mistake: { questionText: snapshot.question, snapshot, timeLimitMs: 60_000 },
      purpose: question.diagnostic ? "diagnostic" : "learning",
      skillId: item?.skillId ?? null,
      timeZone: TIME_ZONE,
      userId,
    };
  });
}

async function readOutcome({ items, skills }: Shared, userId: string) {
  const [attempts, memories, mistakes, owed] = await Promise.all([
    prisma.orm.public.Attempt.where({ userId })
      .orderBy((row) => row.answeredAt.asc())
      .all(),
    prisma.orm.public.LearnerSkill.where({ userId }).all(),
    prisma.orm.public.Mistake.where({ userId }).all(),
    prisma.orm.public.FollowUp.where({ userId }).select("kind").all(),
  ]);

  const itemOf = (id: string | null) => items.findIndex((item) => item.id === id);
  const skillOf = (id: string | null) => skills.findIndex((skill) => skill.id === id);

  return {
    attempts: attempts.map((attempt) => ({
      cause: attempt.cause,
      evidence: attempt.evidence,
      fixed: (attempt.answer as { fixedMistakeIds?: string[] }).fixedMistakeIds?.length ?? 0,
      item: itemOf(attempt.itemId),
    })),
    memories: memories
      .map(({ difficulty, due, lapses, lastReviewedAt, reps, skillId, stability, state }) => ({
        difficulty,
        due,
        lapses,
        lastReviewedAt,
        reps,
        skill: skillOf(skillId),
        stability,
        state,
      }))
      .toSorted((a, b) => a.skill - b.skill),
    mistakes: mistakes
      .map(({ cause, fixedAt, itemId, missedAt, status }) => ({
        cause,
        fixedAt,
        item: itemOf(itemId),
        missedAt,
        status,
      }))
      .toSorted((a, b) => a.item - b.item || a.missedAt.getTime() - b.missedAt.getTime()),
    owed: owed.map(({ kind }) => kind).toSorted(),
  };
}

describe(recordLearnerAnswers, () => {
  it("leaves the same memory, notebook and attempts as recording each answer on its own", async () => {
    const content = await setupContent();
    const [together, oneByOne] = await Promise.all([setupLearner(content), setupLearner(content)]);

    await recordLearnerAnswers(paper(content, together));

    for (const answer of paper(content, oneByOne)) {
      // oxlint-disable-next-line no-await-in-loop -- Each answer must see the ones before it.
      await recordLearnerAnswers([answer]);
    }

    const expected = await readOutcome(content, oneByOne);

    expect(expected.attempts.some(({ fixed }) => fixed > 0)).toBe(true);
    expect(expected.mistakes.some(({ status }) => status === "fixed")).toBe(true);
    await expect(readOutcome(content, together)).resolves.toStrictEqual(expected);
  });
});
