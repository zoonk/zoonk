import { db, eq, foundRow, tables } from "@zoonk/db";
import { attemptFixture, mistakeFixture } from "@zoonk/testing/fixtures/learner";
import {
  studySessionBlockFixture,
  studySessionFixture,
} from "@zoonk/testing/fixtures/study-sessions";
import { subscriptionFixture } from "@zoonk/testing/fixtures/subscriptions";
import { usageRecordsFixture } from "@zoonk/testing/fixtures/usage";
import { MS_PER_DAY } from "@zoonk/utils/date";
import { describe, expect, it, vi } from "vitest";
import { freezeClock } from "../_test-utils/frozen-clock";
import { mockAccountSession, mockGuestSession } from "../_test-utils/mock-session";
import { FREE_LESSON_LIMIT } from "../entitlements/limits";
import { lowGuessOrderItems } from "../learner/_test-utils/placement-tap-items";
import { getLearnerSummary } from "../learner/summary/get-learner-summary";
import {
  daysAgo,
  dueSkillFixture,
  skillQuestionsFixture,
} from "../sessions/_test-utils/session-goal";
import { getBlockItemIds, readBlockPayload } from "../sessions/block-payload";
import { countMissions } from "../sessions/missions";
import { getToday } from "../view-models/today/get-today";
import {
  PATH_NOW,
  PATH_TODAY,
  PATH_ZONE,
  pathGoalFixture,
  pick,
  settleItems,
} from "./_test-utils/path-goal";
import { playBlock, playLesson, readNext, startedStop } from "./_test-utils/play-stop";
import { skipStop } from "./skip-stop";
import { startStop } from "./start-stop";

const REVIEW_KEY = "review:2026-09-30";

type Fixture = Awaited<ReturnType<typeof pathGoalFixture>>;

/** Mistakes from before today on the goal's questions, oldest first, and one skill due for review. */
async function reviewFixture({ mistakes = 1 }: { mistakes?: number } = {}) {
  const fixture = await pathGoalFixture();
  const { goal, skills } = fixture;

  const items = await db.query.items.findMany({
    orderBy: { id: "asc" },
    where: { skillId: { in: skills.slice(1, 6).map((skill) => skill.id) } },
  });

  const missed = await Promise.all(
    items
      .slice(0, mistakes)
      .map((item, index) =>
        mistakeFixture({
          createdAt: daysAgo(mistakes - index),
          itemId: item.id,
          skillId: item.skillId,
          userId: goal.userId,
        }),
      ),
  );

  const due = pick(skills, 8);

  await Promise.all([
    dueSkillFixture({ skillId: due.id, userId: goal.userId }),
    skillQuestionsFixture(due.id),
  ]);

  return { ...fixture, missed };
}

async function finishFirstLesson({ chapters, goal, lessons }: Fixture) {
  await startedStop({ goalId: goal.id, stopKey: `lesson:${lessons[0]?.id}` });
  await playLesson({ lessonId: lessons[0]?.id ?? "", steps: chapters[0]?.rows[0]?.steps ?? [] });
}

/** The learner said they know these topics' basics, so the plan passed over them still to confirm. */
function passOver({ planId, skillIds }: { planId: string; skillIds: string[] }) {
  return db
    .update(tables.plans)
    .set({ settings: { baseChoices: skillIds.map((skillId) => ({ choice: "skip", skillId })) } })
    .where(eq(tables.plans.id, planId))
    .returning()
    .then(foundRow);
}

async function startedReview(goalId: string) {
  await startedStop({ goalId, stopKey: REVIEW_KEY });
  const [block] = await reviewBlocks(goalId);
  return readBlockPayload(block ?? { payload: {} });
}

function reviewBlocks(goalId: string) {
  return db.query.studySessionBlocks.findMany({ where: { kind: "review", session: { goalId } } });
}

describe("the day's Review", () => {
  it("isn't offered before a goal's first finished lesson, then comes next with the skills due and none of the goal's mistakes", async () => {
    freezeClock(PATH_NOW);
    const fixture = await reviewFixture();
    const { goal, lessons, missed, skills } = fixture;
    const before = await readNext(goal.id);

    // Nothing of the goal is studied yet, so there's nothing of its own to go back to.
    expect(before).toMatchObject({ nextKey: `lesson:${lessons[0]?.id}`, review: null });

    await expect(
      startStop({ goalId: goal.id, stopKey: REVIEW_KEY, timeZone: PATH_ZONE }),
    ).resolves.toMatchObject({ status: "changed" });

    await finishFirstLesson(fixture);

    const after = await readNext(goal.id);

    expect(after.nextKey).toBe(REVIEW_KEY);
    expect(after.review).toMatchObject({ afterKey: `lesson:${lessons[0]?.id}`, status: "todo" });

    const { opening, stop } = await startedStop({ goalId: goal.id, stopKey: REVIEW_KEY });

    const [block] = await reviewBlocks(goal.id);
    const payload = readBlockPayload(block ?? { payload: {} });

    expect(opening).toMatchObject({ blockId: block?.id, kind: "session" });
    expect(stop).toMatchObject({ blockId: block?.id, key: REVIEW_KEY, status: "active" });
    expect(payload.daily).toBe(true);
    expect(payload.drills).toStrictEqual([]);

    expect(payload.capsules.map((capsule) => capsule.skillIds)).toStrictEqual([
      [skills[8]?.id],
      [skills[0]?.id],
    ]);

    expect(getBlockItemIds(payload)).toHaveLength(10);
    expect(getBlockItemIds(payload)).not.toContain(missed[0]?.itemId);

    await playBlock({ blockId: block?.id ?? "", sessionId: block?.sessionId ?? "" });

    const done = await readNext(goal.id);

    expect(done.review).toMatchObject({ answeredShare: 1, canSkip: false, status: "done" });
    expect(done.nextKey).toBe(`lesson:${lessons[1]?.id}`);

    await expect(
      db.query.mistakes.findFirst({ where: { id: foundRow(missed).id } }).then(foundRow),
    ).resolves.toMatchObject({ status: "open" });
  });

  it("still plays and finishes a Review saved with mistakes before they left it", async () => {
    freezeClock(PATH_NOW);
    const fixture = await reviewFixture();
    const { goal, missed } = fixture;
    const mistake = pick(missed, 0);

    await finishFirstLesson(fixture);

    // Started by the release before mistakes left it, which saved them as drills first.
    await startedStop({ goalId: goal.id, stopKey: REVIEW_KEY });
    const [block] = await reviewBlocks(goal.id);

    if (!block) {
      throw new Error("Expected the day's Review block");
    }

    const saved = readBlockPayload(block);

    const drill = {
      itemIds: [mistake.itemId ?? ""],
      kind: "retry",
      lessonId: null,
      mistakeId: mistake.id,
    };

    await db
      .update(tables.studySessionBlocks)
      .set({ payload: { ...saved, drills: [drill] } })
      .where(eq(tables.studySessionBlocks.id, block.id));

    await expect(readNext(goal.id)).resolves.toMatchObject({
      nextKey: REVIEW_KEY,
      review: { blockId: block.id, questions: getBlockItemIds(saved).length + 1, status: "active" },
    });

    await playBlock({ blockId: block.id, sessionId: block.sessionId });

    await expect(readNext(goal.id)).resolves.toMatchObject({ review: { status: "done" } });

    await expect(
      db.query.mistakes.findFirst({ where: { id: mistake.id } }).then(foundRow),
    ).resolves.toMatchObject({ status: "fixed" });
  });

  it("is claimed once when two starts arrive together", async () => {
    freezeClock(PATH_NOW);
    const fixture = await reviewFixture();
    const { goal } = fixture;

    await finishFirstLesson(fixture);

    const start = () => startStop({ goalId: goal.id, stopKey: REVIEW_KEY, timeZone: PATH_ZONE });

    const results = await Promise.all([start(), start()]);
    const blocks = await reviewBlocks(goal.id);

    expect(results.map((result) => result.status)).toStrictEqual(["started", "started"]);
    expect(blocks).toHaveLength(1);

    expect(
      results.map((result) => (result.status === "started" ? result.opening : null)),
    ).toStrictEqual([
      { blockId: blocks[0]?.id, kind: "session", sessionId: blocks[0]?.sessionId },
      { blockId: blocks[0]?.id, kind: "session", sessionId: blocks[0]?.sessionId },
    ]);
  });

  it("is gone for the day once skipped, and offered again the next local day", async () => {
    freezeClock(PATH_NOW);
    const fixture = await reviewFixture();
    const { goal, lessons } = fixture;

    await finishFirstLesson(fixture);

    const skipped = await skipStop({ goalId: goal.id, stopKey: REVIEW_KEY, timeZone: PATH_ZONE });

    expect(skipped).toMatchObject({
      next: { nextKey: `lesson:${lessons[1]?.id}`, review: null },
      status: "skipped",
      story: null,
    });

    await expect(reviewBlocks(goal.id)).resolves.toHaveLength(0);

    await expect(
      startStop({ goalId: goal.id, stopKey: REVIEW_KEY, timeZone: PATH_ZONE }),
    ).resolves.toMatchObject({ next: { review: null }, status: "changed" });

    vi.setSystemTime(new Date(PATH_NOW.getTime() + MS_PER_DAY));

    const tomorrow = await readNext(goal.id);

    // On a later day it waits behind that day's first lesson.
    expect(tomorrow.review).toMatchObject({
      afterKey: `lesson:${lessons[1]?.id}`,
      blockId: null,
      canSkip: true,
      key: "review:2026-10-01",
      kind: "review",
      status: "later",
    });

    await expect(
      skipStop({ goalId: goal.id, stopKey: REVIEW_KEY, timeZone: PATH_ZONE }),
    ).resolves.toMatchObject({ next: { review: { status: "later" } }, status: "changed" });
  });

  it.each(["free", "guest"] as const)("comes first at the %s lesson limit", async (tier) => {
    freezeClock(PATH_NOW);
    const fixture = await reviewFixture();
    const { goal, lessons, user } = fixture;

    await finishFirstLesson(fixture);
    vi.setSystemTime(new Date(PATH_NOW.getTime() + MS_PER_DAY));

    if (tier === "guest") {
      await Promise.all([
        db.update(tables.users).set({ isAnonymous: true }).where(eq(tables.users.id, user.id)),
        subscriptionFixture({ referenceId: user.id }),
      ]);

      mockGuestSession(user.id);
    }

    await usageRecordsFixture({
      count: tier === "guest" ? 5 : FREE_LESSON_LIMIT,
      createdAt: PATH_NOW,
      userId: user.id,
    });

    const next = await readNext(goal.id);

    expect(next).toMatchObject({
      nextKey: "review:2026-10-01",
      review: { afterKey: `lesson:${lessons[0]?.id}`, status: "todo" },
    });

    expect(next.block.stops[1]).toMatchObject({
      hold: { limit: { tier }, status: "limitReached" },
      key: `lesson:${lessons[1]?.id}`,
    });
  });

  it("waits behind the day's lesson with its questions on Today, and the summary counts the same missions", async () => {
    freezeClock(PATH_NOW);
    const fixture = await reviewFixture();
    const { goal, lessons, user } = fixture;

    await finishFirstLesson(fixture);
    vi.setSystemTime(new Date(PATH_NOW.getTime() + MS_PER_DAY));

    const today = await getToday({ goalId: goal.id });

    if (today.status !== "ready") {
      throw new Error(`Expected Today, got ${today.status}`);
    }

    const { missions, next } = today.today;
    const review = next.status === "study" ? next.review : null;

    expect(review).toMatchObject({ minutes: null, status: "later" });
    expect(review?.questions).toBeGreaterThan(0);

    expect(missions).toContainEqual(
      expect.objectContaining({ detail: { count: review?.questions }, kind: "review" }),
    );

    mockAccountSession({ user });

    await expect(getLearnerSummary()).resolves.toMatchObject({
      missions: countMissions(missions),
      next: { key: `lesson:${lessons[1]?.id}`, kind: "lesson" },
    });
  });

  it("has no place beside a long task, and comes back with the lessons that follow it", async () => {
    freezeClock(PATH_NOW);

    const { goal, items, lessons, skills, user } = await pathGoalFixture({
      goal: { kind: "exam" },
    });

    const secondBlock = pick(items, 3);

    const item = foundRow(
      await db.query.items.findFirst({ where: { skillId: pick(skills, 1).id } }),
    );

    const session = await studySessionFixture({
      goalId: goal.id,
      localDate: PATH_TODAY,
      userId: user.id,
    });

    await Promise.all([
      dueSkillFixture({ skillId: item.skillId ?? "", userId: user.id }),
      skillQuestionsFixture(item.skillId ?? ""),
      studySessionBlockFixture({
        completedAt: PATH_NOW,
        finishedOn: PATH_TODAY,
        kind: "learn",
        lessonId: pick(lessons, 0).id,
        sessionId: session.id,
        status: "completed",
      }),
      settleItems({
        ids: items.flatMap((row) => (row.position < secondBlock.position ? [row.id] : [])),
      }),
      db
        .update(tables.goals)
        .set({ targetDate: new Date(PATH_TODAY.getTime() + 20 * MS_PER_DAY) })
        .where(eq(tables.goals.id, goal.id)),
    ]);

    // The learner has no mock exams, so the all-topic test is the long task that's due.
    const test = await readNext(goal.id);

    expect(test).toMatchObject({ block: { kind: "longTask" }, nextKey: "test:3", review: null });

    await expect(
      startStop({ goalId: goal.id, stopKey: REVIEW_KEY, timeZone: PATH_ZONE }),
    ).resolves.toMatchObject({ status: "changed" });

    await skipStop({ goalId: goal.id, stopKey: "test:3", timeZone: PATH_ZONE });

    await expect(readNext(goal.id)).resolves.toMatchObject({
      block: { kind: "lessons" },
      nextKey: REVIEW_KEY,
      review: { key: REVIEW_KEY, status: "todo" },
    });
  });

  it("asks a question on each claim still to confirm before the skills due", async () => {
    freezeClock(PATH_NOW);
    const fixture = await reviewFixture({ mistakes: 0 });
    const { goal, plan, skills } = fixture;
    const [first, second] = [pick(skills, 6), pick(skills, 7)];

    // The tap questions written to confirm a claim are asked before its other questions.
    const written = await lowGuessOrderItems(first.id);

    await passOver({ planId: plan.id, skillIds: [first.id, second.id] });
    await finishFirstLesson(fixture);

    const { review } = await readNext(goal.id);
    const payload = await startedReview(goal.id);
    const asked = getBlockItemIds(payload);

    expect(review).toMatchObject({ questions: asked.length, status: "todo" });
    expect(payload.drills).toStrictEqual([]);

    expect(payload.capsules.map((capsule) => capsule.skillIds)).toStrictEqual([
      [first.id],
      [second.id],
      [pick(skills, 8).id],
      [pick(skills, 0).id],
    ]);

    const secondItem = foundRow(await db.query.items.findFirst({ where: { id: pick(asked, 1) } }));

    expect(written.map(({ item }) => item.id)).toContain(asked[0]);
    expect(secondItem.skillId).toBe(second.id);
  });

  it("is held until its ten questions are written, claims and all, and never comes short", async () => {
    freezeClock(PATH_NOW);
    const fixture = await pathGoalFixture();
    const { goal, lessons, plan, skills } = fixture;
    const [claimed, unwritten, studied] = [pick(skills, 6), pick(skills, 7), pick(skills, 8)];

    await db.delete(tables.items).where(eq(tables.items.skillId, unwritten.id));

    await Promise.all([
      passOver({ planId: plan.id, skillIds: [claimed.id, unwritten.id] }),
      dueSkillFixture({ skillId: studied.id, userId: goal.userId }),
    ]);

    await finishFirstLesson(fixture);

    // One question on the claim, three on what's due and the three of today's lesson.
    await expect(readNext(goal.id)).resolves.toMatchObject({
      nextKey: `lesson:${lessons[1]?.id}`,
      review: null,
    });

    await expect(
      startStop({ goalId: goal.id, stopKey: REVIEW_KEY, timeZone: PATH_ZONE }),
    ).resolves.toMatchObject({ status: "changed" });

    const [asked] = await skillQuestionsFixture(studied.id, 3);

    // Asked today already, in the stage's fight or another goal, so it can't make up the ten.
    const attempt = await attemptFixture({
      answeredAt: PATH_NOW,
      itemId: asked?.id,
      skillId: studied.id,
      userId: goal.userId,
    });

    await expect(readNext(goal.id)).resolves.toMatchObject({ review: null });

    await db.delete(tables.attempts).where(eq(tables.attempts.id, attempt.id));

    await expect(readNext(goal.id)).resolves.toMatchObject({
      nextKey: REVIEW_KEY,
      review: { questions: 10, status: "todo" },
    });

    const payload = await startedReview(goal.id);

    expect(payload.capsules.map((capsule) => capsule.skillIds)).toStrictEqual([
      [claimed.id],
      [studied.id],
      [pick(skills, 0).id],
    ]);

    expect(getBlockItemIds(payload)).toHaveLength(10);
  });
});
