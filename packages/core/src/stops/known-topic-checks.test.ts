import { db, eq, foundRow, tables } from "@zoonk/db";
import { attemptFixture } from "@zoonk/testing/fixtures/learner";
import { describe, expect, it } from "vitest";
import { freezeClock } from "../_test-utils/frozen-clock";
import { listFollowUps } from "../follow-ups/follow-up-rows";
import { lowGuessOrderItems } from "../learner/_test-utils/placement-tap-items";
import { requestClaimQuestionsFor } from "../lookahead/claim-questions";
import { addBackToPlan } from "../plans/add-back-to-plan";
import { parsePlanSettings } from "../plans/path/plan-state";
import { refreshGoalPath } from "../plans/refresh-goal-path";
import {
  daysAgo,
  dueSkillFixture,
  skillQuestionsFixture,
} from "../sessions/_test-utils/session-goal";
import { readBlockPayload } from "../sessions/block-payload";
import {
  PATH_NOW,
  PATH_ZONE,
  listItems,
  pathGoalFixture,
  pick,
  settleItems,
} from "./_test-utils/path-goal";
import { playBlock, playLesson, readNext, startedStop } from "./_test-utils/play-stop";
import { skipStop } from "./skip-stop";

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

  it("are any of them for a learner who never said, until a subject's first miss", async () => {
    freezeClock(PATH_NOW);

    const { goal, items, plan, skills } = await pathGoalFixture({
      chapters: [LAW, LAW, MATH, MATH].map((area, index) => ({
        area,
        lessons: 4,
        title: `${area} ${index}`,
      })),
      goal: { kind: "exam" },
    });

    const [acts, bidding, percentages, interest] = skills.map(({ id }) => id);
    const opened = pick(items, 0).skillId;

    const listChecks = async () => {
      await refreshGoalPath({ goalId: goal.id });
      const saved = foundRow(await db.query.plans.findFirst({ where: { id: plan.id } }));
      return new Set(parsePlanSettings(saved.settings).reviewChecks);
    };

    await settleItems({ ids: [pick(items, 0).id] });
    const ahead = new Set([acts, bidding, percentages, interest]);
    ahead.delete(opened ?? "");

    await expect(listChecks()).resolves.toStrictEqual(ahead);

    const missed = opened === bidding ? acts : bidding;
    const [question] = await skillQuestionsFixture(missed ?? "", 1);

    await attemptFixture({
      answeredAt: daysAgo(1),
      evidence: "independent",
      isCorrect: false,
      itemId: question?.id,
      skillId: missed,
      userId: goal.userId,
    });

    await expect(listChecks()).resolves.toStrictEqual(
      new Set([percentages, interest].filter((id) => id !== opened)),
    );
  });

  it("gets a question written for each that has none to check it with", async () => {
    const { goal, law } = await knowsLawFixture();
    const request = await requestClaimQuestionsFor({ goalId: goal.id, userId: goal.userId });

    expect(new Set(request.status === "start" ? request.skillIds : [])).toStrictEqual(new Set(law));
  });
});

/** They asked for interest next, which `right` answers from before the plan taught it say they know. */
async function answeredInterest(right: number) {
  freezeClock(PATH_NOW);

  const fixture = await pathGoalFixture({
    chapters: ["Interest", "Ratios"].map((title) => ({ area: MATH, lessons: 4, title })),
    goal: { kind: "exam" },
  });

  const { goal, plan, skills } = fixture;
  const interest = pick(skills, 0);
  const questions = await lowGuessOrderItems(interest.id);

  await Promise.all(
    questions.map(({ item }, index) =>
      attemptFixture({
        answeredAt: daysAgo(1),
        evidence: "independent",
        isCorrect: index < right,
        itemId: item.id,
        skillId: interest.id,
        userId: goal.userId,
      }),
    ),
  );

  await db
    .update(tables.plans)
    .set({ settings: { chapterMoves: [{ skillIds: [interest.id], to: "next" }] } })
    .where(eq(tables.plans.id, plan.id));

  await refreshGoalPath({ goalId: goal.id });

  const own = fixture.items.filter(
    ({ kind, skillId }) => kind === "lesson" && skillId === interest.id,
  );

  const stopKey = `lesson:${pick(own, 0).lessonId}`;

  return {
    ...fixture,
    interest,
    skipTopic: () => skipStop({ goalId: goal.id, scope: "topic", stopKey, timeZone: PATH_ZONE }),
    stopKey,
  };
}

describe("a topic an exam's learner has shown they know", () => {
  it("is offered whole on its next lesson, and skipping it counts its lessons as known until an undo", async () => {
    const { goal, interest, plan, skipTopic, stopKey } = await answeredInterest(3);

    const readOffer = async () => {
      const { block, nextKey } = await readNext(goal.id);
      return block.stops.find(({ key }) => key === nextKey);
    };

    await expect(readOffer()).resolves.toMatchObject({ canSkipTopic: true, key: stopKey });

    await expect(skipTopic()).resolves.toMatchObject({ status: "skipped", story: null });

    const statuses = async () => {
      const items = await listItems(plan.id);

      return items.flatMap(({ kind, skillId, status }) =>
        kind === "lesson" && skillId === interest.id ? [status] : [],
      );
    };

    await expect(statuses()).resolves.toStrictEqual([
      "testedOut",
      "testedOut",
      "testedOut",
      "testedOut",
    ]);

    await expect(skipTopic()).resolves.toMatchObject({ status: "changed" });

    await addBackToPlan({ goalId: goal.id, key: stopKey, scope: "topic" });

    await expect(statuses()).resolves.toStrictEqual(["todo", "todo", "todo", "todo"]);
    await expect(readOffer()).resolves.toMatchObject({ canSkipTopic: true, key: stopKey });
  });

  it("stays when a miss came after the screen that offered it", async () => {
    const { skipTopic } = await answeredInterest(2);

    await expect(skipTopic()).resolves.toMatchObject({ status: "changed" });
  });
});
