import { prisma } from "@zoonk/db";
import { goalFixture } from "@zoonk/testing/fixtures/goals";
import { attemptFixture, mistakeFixture } from "@zoonk/testing/fixtures/learner";
import {
  studySessionBlockFixture,
  studySessionFixture,
} from "@zoonk/testing/fixtures/study-sessions";
import { MS_PER_DAY } from "@zoonk/utils/date";
import { describe, expect, it, vi } from "vitest";
import { freezeClock } from "../_test-utils/frozen-clock";
import { mockAccountSession } from "../_test-utils/mock-session";
import { FREE_LESSON_LIMIT } from "../entitlements/limits";
import { lowGuessOrderItems } from "../learner/_test-utils/placement-tap-items";
import { getLearnerSummary } from "../learner/summary/get-learner-summary";
import { daysAgo, dueSkillFixture } from "../sessions/_test-utils/session-goal";
import { getBlockItemIds, readBlockPayload } from "../sessions/block-payload";
import { countMissions } from "../sessions/missions";
import { getToday } from "../view-models/today/get-today";
import { expectSet, playBlock, playLesson, readSetId, startedStop } from "./_test-utils/play-stop";
import {
  SET_NOW,
  SET_TODAY,
  SET_ZONE,
  finishedSets,
  pick,
  setGoalFixture,
} from "./_test-utils/set-goal";
import { getGoalNext } from "./get-goal-next";
import { skipStop } from "./skip-stop";
import { startStop } from "./start-stop";

const REVIEW_KEY = "review:2026-09-30";

type Fixture = Awaited<ReturnType<typeof setGoalFixture>>;

function setClock(now = SET_NOW) {
  freezeClock();
  vi.setSystemTime(now);
}

async function readNext(goalId: string) {
  const result = await getGoalNext({ goalId });
  return expectSet(result.status === "ready" ? result.next : undefined);
}

/** Mistakes from before today on the goal's questions, oldest first, and one skill due for review. */
async function reviewFixture({ mistakes = 1 }: { mistakes?: number } = {}) {
  const fixture = await setGoalFixture();
  const { goal, skills } = fixture;

  const items = await prisma.item.findMany({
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

  await dueSkillFixture({ skillId: skills[8]?.id ?? "", userId: goal.userId });

  return { ...fixture, missed };
}

async function finishFirstLesson({ chapters, goal, lessons }: Fixture) {
  await startedStop({ goalId: goal.id, stopKey: `lesson:${lessons[0]?.id}` });
  await playLesson({ lessonId: lessons[0]?.id ?? "", steps: chapters[0]?.rows[0]?.steps ?? [] });
}

/** The learner said they know these topics' basics, so the plan passed over them still to confirm. */
function passOver({ planId, skillIds }: { planId: string; skillIds: string[] }) {
  return prisma.plan.update({
    data: { settings: { baseChoices: skillIds.map((skillId) => ({ choice: "skip", skillId })) } },
    where: { id: planId },
  });
}

async function startedReview({ goalId, setId }: { goalId: string; setId?: string }) {
  await startedStop({ goalId, setId, stopKey: REVIEW_KEY });
  const [block] = await reviewBlocks(goalId);
  return readBlockPayload(block ?? { payload: {} });
}

function reviewBlocks(goalId: string) {
  return prisma.studySessionBlock.findMany({ where: { kind: "review", session: { goalId } } });
}

describe("the day's Review", () => {
  it("isn't offered before a goal's first finished lesson, then comes next with mistakes before the skills due", async () => {
    setClock();
    const fixture = await reviewFixture();
    const { goal, lessons, missed, skills } = fixture;
    const before = await readNext(goal.id);

    // Nothing of the goal is studied yet, so there's nothing of its own to go back to.
    expect(before).toMatchObject({ nextKey: `lesson:${lessons[0]?.id}`, review: null });

    await expect(
      startStop({
        goalId: goal.id,
        setId: await readSetId(goal.id),
        stopKey: REVIEW_KEY,
        timeZone: SET_ZONE,
      }),
    ).resolves.toMatchObject({ status: "changed" });

    await finishFirstLesson(fixture);

    const after = await readNext(goal.id);

    expect(after.nextKey).toBe(REVIEW_KEY);
    expect(after.review).toMatchObject({ afterKey: `lesson:${lessons[0]?.id}`, status: "todo" });

    const { opening, stop } = await startedStop({
      goalId: goal.id,
      setId: after.set.id,
      stopKey: REVIEW_KEY,
    });

    const [block] = await reviewBlocks(goal.id);
    const payload = readBlockPayload(block ?? { payload: {} });

    expect(opening).toMatchObject({ blockId: block?.id, kind: "session" });
    expect(stop).toMatchObject({ blockId: block?.id, key: REVIEW_KEY, status: "active" });
    expect(payload.daily).toBe(true);

    expect(payload.drills).toStrictEqual([
      { itemIds: [missed[0]?.itemId], kind: "retry", lessonId: null, mistakeId: missed[0]?.id },
    ]);

    expect(payload.capsules.map((capsule) => capsule.skillIds)).toStrictEqual([[skills[8]?.id]]);
    expect(getBlockItemIds(payload)[0]).toBe(missed[0]?.itemId);

    await playBlock({ blockId: block?.id ?? "", sessionId: block?.sessionId ?? "" });

    const done = await readNext(goal.id);

    expect(done.review).toMatchObject({ answeredShare: 1, canSkip: false, status: "done" });
    expect(done.nextKey).toBe(`lesson:${lessons[1]?.id}`);

    await expect(
      prisma.mistake.findUniqueOrThrow({ where: { id: missed[0]?.id } }),
    ).resolves.toMatchObject({ status: "fixed" });
  });

  it("is claimed once when two starts arrive together", async () => {
    setClock();
    const fixture = await reviewFixture();
    const { goal } = fixture;

    await finishFirstLesson(fixture);

    const { set } = await readNext(goal.id);

    const start = () =>
      startStop({ goalId: goal.id, setId: set.id, stopKey: REVIEW_KEY, timeZone: SET_ZONE });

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
    setClock();
    const fixture = await reviewFixture();
    const { goal, lessons } = fixture;

    await finishFirstLesson(fixture);

    const skipped = await skipStop({
      goalId: goal.id,
      setId: await readSetId(goal.id),
      stopKey: REVIEW_KEY,
      timeZone: SET_ZONE,
    });

    expect(skipped).toMatchObject({
      next: { nextKey: `lesson:${lessons[1]?.id}`, review: null },
      status: "skipped",
      story: null,
    });

    await expect(reviewBlocks(goal.id)).resolves.toHaveLength(0);

    await expect(
      startStop({
        goalId: goal.id,
        setId: await readSetId(goal.id),
        stopKey: REVIEW_KEY,
        timeZone: SET_ZONE,
      }),
    ).resolves.toMatchObject({ next: { review: null }, status: "changed" });

    vi.setSystemTime(new Date(SET_NOW.getTime() + MS_PER_DAY));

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
      skipStop({
        goalId: goal.id,
        setId: await readSetId(goal.id),
        stopKey: REVIEW_KEY,
        timeZone: SET_ZONE,
      }),
    ).resolves.toMatchObject({ next: { review: { status: "later" } }, status: "changed" });
  });

  it("places the waiting Review after the lesson the learner can still open", async () => {
    setClock();
    const fixture = await reviewFixture();
    const { goal, lessons, user } = fixture;

    await finishFirstLesson(fixture);
    vi.setSystemTime(new Date(SET_NOW.getTime() + MS_PER_DAY));

    const admitted = pick(lessons, 2);

    await prisma.usageRecord.createMany({
      data: Array.from({ length: FREE_LESSON_LIMIT - 1 }, (_, index) => ({
        countedAt: SET_NOW,
        createdAt: SET_NOW,
        kind: "lessonStart" as const,
        targetId: index === 0 ? admitted.id : crypto.randomUUID(),
        userId: user.id,
      })),
    });

    const next = await readNext(goal.id);

    expect(next.nextKey).toBe(`lesson:${admitted.id}`);
    expect(next.review).toMatchObject({ afterKey: next.nextKey, status: "later" });
  });

  it("waits behind the day's lesson with its questions on Today, and the summary counts the same missions", async () => {
    setClock();
    const fixture = await reviewFixture();
    const { goal, lessons, user } = fixture;

    await finishFirstLesson(fixture);
    vi.setSystemTime(new Date(SET_NOW.getTime() + MS_PER_DAY));

    const today = await getToday({ goalId: goal.id });

    if (today.status !== "ready") {
      throw new Error(`Expected Today, got ${today.status}`);
    }

    const { missions, next } = today.today;
    const review = next.status === "set" ? next.review : null;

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

  it("never holds more than ten questions, and leaves what didn't fit where it was", async () => {
    setClock();
    const fixture = await reviewFixture({ mistakes: 12 });
    const { goal, missed } = fixture;

    await finishFirstLesson(fixture);

    const { review, set } = await readNext(goal.id);

    expect(review).toMatchObject({ questions: 10, status: "todo" });

    await startedStop({ goalId: goal.id, setId: set.id, stopKey: REVIEW_KEY });

    const [block] = await reviewBlocks(goal.id);
    const payload = readBlockPayload(block ?? { payload: {} });

    expect(getBlockItemIds(payload)).toStrictEqual(missed.slice(0, 10).map((row) => row.itemId));
    expect(payload.capsules).toStrictEqual([]);

    await expect(
      prisma.mistake.count({ where: { status: "open", userId: goal.userId } }),
    ).resolves.toBe(12);
  });

  it("holds only the goal's own mistakes, never one missed before the goal began", async () => {
    setClock();
    const fixture = await setGoalFixture();
    const { goal, skills, user } = fixture;

    const items = await prisma.item.findMany({
      orderBy: { id: "asc" },
      where: { skillId: pick(skills, 1).id },
    });

    // The same topic was in an earlier goal, where the learner missed a question on it.
    const [inherited, own] = await Promise.all([
      mistakeFixture({
        createdAt: new Date(goal.createdAt.getTime() - MS_PER_DAY),
        itemId: pick(items, 0).id,
        skillId: pick(items, 0).skillId,
        userId: user.id,
      }),
      mistakeFixture({
        createdAt: daysAgo(2),
        itemId: pick(items, 1).id,
        skillId: pick(items, 1).skillId,
        userId: user.id,
      }),
    ]);

    await finishFirstLesson(fixture);

    const { review, set } = await readNext(goal.id);

    expect(review).toMatchObject({ questions: 1, status: "todo" });

    await startedStop({ goalId: goal.id, setId: set.id, stopKey: REVIEW_KEY });

    const [block] = await reviewBlocks(goal.id);

    expect(readBlockPayload(block ?? { payload: {} }).drills).toMatchObject([
      { mistakeId: own.id },
    ]);

    await expect(
      prisma.mistake.findUniqueOrThrow({ where: { id: inherited.id } }),
    ).resolves.toMatchObject({ status: "open" });
  });

  it("leaves out a mistake made in another goal on a topic both goals teach", async () => {
    setClock();
    const fixture = await setGoalFixture();
    const { goal, skills, user } = fixture;

    const items = await prisma.item.findMany({
      orderBy: { id: "asc" },
      where: { skillId: pick(skills, 1).id },
    });

    const other = await goalFixture({ createdAt: goal.createdAt, userId: user.id });

    const [elsewhere, here] = await Promise.all(
      [other.id, goal.id].map((goalId) =>
        studySessionFixture({ goalId, localDate: daysAgo(1), userId: user.id }),
      ),
    );

    // An answer from before sessions named their goal stays the learner's mistake on the topic.
    const [foreign, own, unscoped] = await Promise.all(
      [elsewhere?.id, here?.id, null].map(async (studySessionId, index) => {
        const item = pick(items, index);

        const attempt = await attemptFixture({
          answeredAt: daysAgo(1),
          isCorrect: false,
          itemId: item.id,
          skillId: item.skillId,
          studySessionId,
          userId: user.id,
        });

        return mistakeFixture({
          attemptId: attempt.id,
          createdAt: daysAgo(3 - index),
          itemId: item.id,
          skillId: item.skillId,
          userId: user.id,
        });
      }),
    );

    await finishFirstLesson(fixture);

    const { review, set } = await readNext(goal.id);

    expect(review).toMatchObject({ questions: 2, status: "todo" });

    const payload = await startedReview({ goalId: goal.id, setId: set.id });

    expect(payload.drills.map((drill) => drill.mistakeId)).toStrictEqual([own?.id, unscoped?.id]);

    await expect(
      prisma.mistake.findUniqueOrThrow({ where: { id: foreign?.id } }),
    ).resolves.toMatchObject({ status: "open" });
  });

  it("has no place beside a long task, and comes back with the lessons that follow it", async () => {
    setClock();
    const fixture = await setGoalFixture({ goal: { kind: "exam" } });
    const { goal, lessons, skills, user } = fixture;

    const item = await prisma.item.findFirstOrThrow({ where: { skillId: pick(skills, 1).id } });

    const session = await studySessionFixture({
      goalId: goal.id,
      localDate: SET_TODAY,
      userId: user.id,
    });

    await Promise.all([
      mistakeFixture({
        createdAt: daysAgo(1),
        itemId: item.id,
        skillId: item.skillId,
        userId: user.id,
      }),
      studySessionBlockFixture({
        completedAt: SET_NOW,
        finishedOn: SET_TODAY,
        kind: "learn",
        lessonId: pick(lessons, 0).id,
        sessionId: session.id,
        status: "completed",
      }),
      finishedSets({ count: 5, goalId: goal.id }),
    ]);

    // The learner has no mock exams, so the all-topic test is the long task that's due.
    const test = await readNext(goal.id);

    expect(test).toMatchObject({ nextKey: "test", review: null, set: { kind: "test" } });

    await expect(
      startStop({
        goalId: goal.id,
        setId: await readSetId(goal.id),
        stopKey: REVIEW_KEY,
        timeZone: SET_ZONE,
      }),
    ).resolves.toMatchObject({ status: "changed" });

    await skipStop({
      goalId: goal.id,
      setId: await readSetId(goal.id),
      stopKey: "test",
      timeZone: SET_ZONE,
    });

    await expect(readNext(goal.id)).resolves.toMatchObject({
      nextKey: REVIEW_KEY,
      review: { key: REVIEW_KEY, status: "todo" },
      set: { kind: "lessons" },
    });
  });

  it("asks a question on each claim still to confirm after the mistakes and before the skills due", async () => {
    setClock();
    const fixture = await reviewFixture({ mistakes: 5 });
    const { goal, missed, plan, skills } = fixture;
    const [first, second] = [pick(skills, 6), pick(skills, 7)];

    // The tap questions written to confirm a claim are asked before its other questions.
    const written = await lowGuessOrderItems(first.id);

    await passOver({ planId: plan.id, skillIds: [first.id, second.id] });
    await finishFirstLesson(fixture);

    const { review, set } = await readNext(goal.id);

    expect(review).toMatchObject({ questions: 10, status: "todo" });

    const payload = await startedReview({ goalId: goal.id, setId: set.id });
    const asked = getBlockItemIds(payload);

    expect(payload.drills.map((drill) => drill.mistakeId)).toStrictEqual(
      missed.map((row) => row.id),
    );

    expect(payload.capsules.map((capsule) => capsule.skillIds)).toStrictEqual([
      [first.id],
      [second.id],
      [pick(skills, 8).id],
    ]);

    const secondItem = await prisma.item.findUniqueOrThrow({ where: { id: pick(asked, 6) } });

    expect(asked).toHaveLength(10);
    expect(asked.slice(0, 5)).toStrictEqual(missed.map((row) => row.itemId));
    expect(written.map(({ item }) => item.id)).toContain(asked[5]);
    expect(secondItem.skillId).toBe(second.id);
  });

  it("leaves a claim that doesn't fit in the ten for another day, uncounted", async () => {
    setClock();
    const fixture = await reviewFixture({ mistakes: 9 });
    const { goal, plan, skills } = fixture;

    await passOver({ planId: plan.id, skillIds: [pick(skills, 6).id, pick(skills, 7).id] });
    await finishFirstLesson(fixture);

    const { review, set } = await readNext(goal.id);

    expect(review).toMatchObject({ questions: 10 });

    const payload = await startedReview({ goalId: goal.id, setId: set.id });

    expect(payload.drills).toHaveLength(9);

    expect(payload.capsules.map((capsule) => capsule.skillIds)).toStrictEqual([
      [pick(skills, 6).id],
    ]);
  });

  it("is offered for claims alone, but only after the goal's first finished lesson", async () => {
    setClock();
    const fixture = await setGoalFixture();
    const { goal, lessons, plan, skills } = fixture;

    await passOver({ planId: plan.id, skillIds: [pick(skills, 6).id] });

    await expect(readNext(goal.id)).resolves.toMatchObject({
      nextKey: `lesson:${lessons[0]?.id}`,
      review: null,
    });

    await finishFirstLesson(fixture);

    const after = await readNext(goal.id);

    expect(after).toMatchObject({ nextKey: REVIEW_KEY, review: { questions: 1, status: "todo" } });

    const payload = await startedReview({ goalId: goal.id, setId: after.set.id });

    expect(payload).toMatchObject({
      capsules: [{ itemIds: [expect.any(String)], skillIds: [pick(skills, 6).id] }],
      drills: [],
    });
  });

  it("leaves out a claim whose questions aren't written yet, and holds nothing back for it", async () => {
    setClock();
    const fixture = await setGoalFixture();
    const { goal, lessons, plan, skills } = fixture;
    const unwritten = pick(skills, 6);

    await prisma.item.deleteMany({ where: { skillId: unwritten.id } });
    await passOver({ planId: plan.id, skillIds: [unwritten.id] });
    await finishFirstLesson(fixture);

    await expect(readNext(goal.id)).resolves.toMatchObject({
      nextKey: `lesson:${lessons[1]?.id}`,
      review: null,
    });

    await expect(
      startStop({
        goalId: goal.id,
        setId: await readSetId(goal.id),
        stopKey: REVIEW_KEY,
        timeZone: SET_ZONE,
      }),
    ).resolves.toMatchObject({ status: "changed" });
  });
});
