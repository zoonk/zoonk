import { prisma } from "@zoonk/db";
import {
  studySessionBlockFixture,
  studySessionFixture,
} from "@zoonk/testing/fixtures/study-sessions";
import { buildDailyReview, toReviewPayload } from "../../sets/_utils/daily-review";
import { loadSetFacts } from "../../sets/_utils/set-facts";
import { buildSetPractice } from "../../sets/_utils/set-practice";

async function questionFacts(goalId: string) {
  const goal = await prisma.goal.findUniqueOrThrow({ where: { id: goalId } });
  const now = new Date();
  const facts = await loadSetFacts({ goal, now });

  if (!facts) {
    throw new Error("Expected a saved path");
  }

  return { facts, goal, now };
}

export async function setPracticeFixture(goalId: string) {
  const input = await questionFacts(goalId);
  const skillIds = input.facts.items.flatMap(({ skillId }) => (skillId ? [skillId] : []));
  const practice = await buildSetPractice({ ...input, skillIds });
  const { goal } = input;

  if (!practice) {
    throw new Error("Expected set practice questions");
  }

  const session = await studySessionFixture({ goalId, userId: goal.userId });

  return studySessionBlockFixture({
    kind: "practice",
    payload: practice.payload,
    sessionId: session.id,
    status: "active",
  });
}

export async function dailyReviewFixture(goalId: string) {
  const { facts, goal } = await questionFacts(goalId);

  const review = await buildDailyReview({
    goal,
    items: facts.items,
    timeZone: facts.timeZone,
    today: facts.today,
  });

  if (!review) {
    throw new Error("Expected due review questions");
  }

  const session = await studySessionFixture({ goalId, userId: goal.userId });

  const block = await studySessionBlockFixture({
    kind: "review",
    payload: toReviewPayload(review),
    sessionId: session.id,
    status: "active",
  });

  return { block, review, session };
}
