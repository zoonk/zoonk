import { db, foundRow } from "@zoonk/db";
import { describe, expect, it } from "vitest";
import { freezeClock } from "../_test-utils/frozen-clock";
import { listFollowUps } from "../follow-ups/follow-up-rows";
import { requestClaimQuestionsFor } from "../lookahead/claim-questions";
import { refreshGoalPath } from "../plans/refresh-goal-path";
import { dueSkillFixture, skillQuestionsFixture } from "../sessions/_test-utils/session-goal";
import { readBlockPayload } from "../sessions/block-payload";
import { PATH_NOW, listItems, pathGoalFixture, pick, settleItems } from "./_test-utils/path-goal";
import { playBlock, playLesson, readNext, startedStop } from "./_test-utils/play-stop";

const REVIEW_KEY = "review:2026-09-30";
const LAW = "Law";
const MATH = "Math";

/**
 * Someone who said they know law, back the day after their first two lessons, which are due. A mock
 * already asked them about ratios, which their path hasn't taught.
 */
async function knowsLawFixture() {
  freezeClock(PATH_NOW);

  const fixture = await pathGoalFixture({
    chapters: [
      { area: LAW, lessons: 4, title: "Public acts" },
      { area: LAW, lessons: 4, title: "Bidding" },
      { area: MATH, lessons: 4, title: "Percentages" },
      { area: MATH, lessons: 4, title: "Interest" },
      { area: MATH, lessons: 4, title: "Ratios" },
    ],
    goal: { details: { knownSubjects: [LAW], placementDeclined: true }, kind: "exam" },
  });

  const { chapters, goal, items, skills } = fixture;
  const [acts, bidding, percentages, interest, ratios] = skills.map(({ id }) => id);

  await settleItems({ ids: items.slice(0, 2).map(({ id }) => id) });

  await Promise.all([
    ...[percentages, ratios].map((skillId) =>
      dueSkillFixture({ skillId: skillId ?? "", userId: goal.userId }),
    ),
    skillQuestionsFixture(percentages ?? ""),
  ]);

  const { lesson, steps } = pick(pick(chapters, 3).rows, 0);
  await startedStop({ goalId: goal.id, stopKey: `lesson:${lesson.id}` });
  await playLesson({ lessonId: lesson.id, steps });

  return { ...fixture, law: [acts, bidding], math: [percentages, interest], ratios };
}

async function startedReview(goalId: string) {
  await startedStop({ goalId, stopKey: REVIEW_KEY });

  const block = foundRow(
    await db.query.studySessionBlocks.findFirst({ where: { kind: "review", session: { goalId } } }),
  );

  return { block, topics: readBlockPayload(block).capsules.flatMap(({ skillIds }) => skillIds) };
}

async function listPlannedTopics(planId: string) {
  const items = await listItems(planId);

  return items.flatMap(({ kind, skillId, status }) =>
    kind === "lesson" && status === "todo" && skillId ? [skillId] : [],
  );
}

describe("the topics an exam's path puts off as known", () => {
  it("asks one question on each in the day's Review, before what's due, and none on what no lesson taught yet", async () => {
    const { goal, law, math, ratios } = await knowsLawFixture();

    await expect(readNext(goal.id)).resolves.toMatchObject({
      review: { key: REVIEW_KEY, questions: 10, status: "todo" },
    });

    const { topics } = await startedReview(goal.id);

    expect(new Set(topics.slice(0, 2))).toStrictEqual(new Set(law));
    expect(new Set(topics.slice(2))).toStrictEqual(new Set(math));
    expect(topics).not.toContain(ratios);
  });

  it("brings them forward once the learner misses them", async () => {
    const { goal, law, plan, user } = await knowsLawFixture();
    const before = await listPlannedTopics(plan.id);
    const { block } = await startedReview(goal.id);

    await playBlock({ blockId: block.id, right: false, sessionId: block.sessionId });

    // The preparation a finished Review owes lays the plan out again before it writes anything.
    await expect(listFollowUps(user.id)).resolves.toContainEqual(
      expect.objectContaining({
        input: expect.objectContaining({ goalId: goal.id }),
        kind: "prepareGoalLessons",
      }),
    );

    await refreshGoalPath({ goalId: goal.id });

    const after = await listPlannedTopics(plan.id);
    const firstOf = (topics: string[]) => topics.findIndex((topic) => law.includes(topic));

    expect(firstOf(after)).toBeLessThan(firstOf(before));
  });

  it("gets a question written for each that has none to check it with", async () => {
    const { goal, law } = await knowsLawFixture();
    const request = await requestClaimQuestionsFor({ goalId: goal.id, userId: goal.userId });

    expect(new Set(request.status === "start" ? request.skillIds : [])).toStrictEqual(new Set(law));
  });
});
