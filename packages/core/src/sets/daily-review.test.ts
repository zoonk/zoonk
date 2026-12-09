import { prisma } from "@zoonk/db";
import { mistakeFixture } from "@zoonk/testing/fixtures/learner";
import {
  studySessionBlockFixture,
  studySessionFixture,
} from "@zoonk/testing/fixtures/study-sessions";
import { MS_PER_DAY } from "@zoonk/utils/date";
import { describe, expect, it, vi } from "vitest";
import { freezeClock } from "../_test-utils/frozen-clock";
import { daysAgo, dueSkillFixture } from "../sessions/_test-utils/session-goal";
import { getBlockItemIds, readBlockPayload } from "../sessions/block-payload";
import { expectSet, playBlock, playLesson, startedStop } from "./_test-utils/play-stop";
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
  await startedStop({ goalId: goal.id, setId: null, stopKey: `lesson:${lessons[0]?.id}` });
  await playLesson({ lessonId: lessons[0]?.id ?? "", steps: chapters[0]?.rows[0]?.steps ?? [] });
}

function reviewBlocks(goalId: string) {
  return prisma.studySessionBlock.findMany({ where: { kind: "review", session: { goalId } } });
}

describe("the day's Review", () => {
  it("waits behind the day's first lesson, then comes next with mistakes before the skills due", async () => {
    setClock();
    const fixture = await reviewFixture();
    const { goal, lessons, missed, skills } = fixture;
    const before = await readNext(goal.id);

    expect(before.nextKey).toBe(`lesson:${lessons[0]?.id}`);

    expect(before.review).toMatchObject({
      afterKey: `lesson:${lessons[0]?.id}`,
      blockId: null,
      canSkip: true,
      key: REVIEW_KEY,
      kind: "review",
      questions: 4,
      status: "later",
    });

    await expect(
      startStop({ goalId: goal.id, setId: null, stopKey: REVIEW_KEY, timeZone: SET_ZONE }),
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
      setId: null,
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
      startStop({ goalId: goal.id, setId: null, stopKey: REVIEW_KEY, timeZone: SET_ZONE }),
    ).resolves.toMatchObject({ next: { review: null }, status: "changed" });

    vi.setSystemTime(new Date(SET_NOW.getTime() + MS_PER_DAY));

    const tomorrow = await readNext(goal.id);

    expect(tomorrow.review).toMatchObject({ key: "review:2026-10-01", status: "later" });

    await expect(
      skipStop({ goalId: goal.id, setId: null, stopKey: REVIEW_KEY, timeZone: SET_ZONE }),
    ).resolves.toMatchObject({ next: { review: { status: "later" } }, status: "changed" });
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
      startStop({ goalId: goal.id, setId: null, stopKey: REVIEW_KEY, timeZone: SET_ZONE }),
    ).resolves.toMatchObject({ status: "changed" });

    await skipStop({ goalId: goal.id, setId: null, stopKey: "test", timeZone: SET_ZONE });

    await expect(readNext(goal.id)).resolves.toMatchObject({
      nextKey: REVIEW_KEY,
      review: { key: REVIEW_KEY, status: "todo" },
      set: { kind: "lessons" },
    });
  });
});
