import { db, foundRow } from "@zoonk/db";
import {
  studySessionBlockFixture,
  studySessionFixture,
} from "@zoonk/testing/fixtures/study-sessions";
import { buildBlockPractice } from "../../stops/_utils/block-practice";
import { buildDailyReview, toReviewPayload } from "../../stops/_utils/daily-review";
import { loadPathFacts } from "../../stops/_utils/path-facts";

async function questionFacts(goalId: string) {
  const goal = foundRow(await db.query.goals.findFirst({ where: { id: goalId } }));
  const now = new Date();
  const facts = await loadPathFacts({ goal, now });

  if (!facts) {
    throw new Error("Expected a saved path");
  }

  return { facts, goal, now };
}

export async function blockPracticeFixture(goalId: string) {
  const input = await questionFacts(goalId);
  const skillIds = input.facts.items.flatMap(({ skillId }) => (skillId ? [skillId] : []));
  const practice = await buildBlockPractice({ ...input, skillIds });
  const { goal } = input;

  if (!practice) {
    throw new Error("Expected practice questions");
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

  const review = await buildDailyReview({ facts, goal });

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
