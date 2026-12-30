import { db, eq, foundRow, matching, tables } from "@zoonk/db";
import { courseFixture } from "@zoonk/testing/fixtures/courses";
import { subscriptionFixture } from "@zoonk/testing/fixtures/subscriptions";
import { describe, expect, it } from "vitest";
import { freezeClock } from "../_test-utils/frozen-clock";
import { claimCourseCertificate } from "../certificates/claim-course-certificate";
import { loadMilestoneCounts } from "../milestones/award-milestones";
import { refreshGoalPath } from "../plans/refresh-goal-path";
import { readBlockPayload } from "../sessions/block-payload";
import {
  PATH_NOW,
  PATH_ZONE,
  listItems,
  pathGoalFixture,
  pick,
  settleItems,
} from "./_test-utils/path-goal";
import { playLesson, readNext, skippedStop, startedStop } from "./_test-utils/play-stop";
import { skipStop } from "./skip-stop";

describe(skipStop, () => {
  it("takes a lesson out of the plan for good, through a rebuild too", async () => {
    freezeClock(PATH_NOW);
    const { goal, items, lessons } = await pathGoalFixture();
    const result = await skippedStop({ goalId: goal.id, stopKey: `lesson:${lessons[0]?.id}` });

    expect(result).toMatchObject({
      next: { nextKey: `lesson:${lessons[1]?.id}`, stage: { lessonsDone: 0, lessonsTotal: 1 } },
      story: null,
    });

    await refreshGoalPath({ goalId: goal.id });

    const next = await readNext(goal.id);

    expect(next).toMatchObject({ nextKey: `lesson:${lessons[1]?.id}`, stage: { lessonsTotal: 1 } });

    expect(next.block.stops.map(({ lessonId }) => lessonId)).not.toContain(lessons[0]?.id);

    await expect(
      db.query.planItems.findFirst({ where: { id: foundRow(items).id } }).then(foundRow),
    ).resolves.toMatchObject({ status: "skipped" });
  });

  it("goes on past a stage skipped whole with no story to tell", async () => {
    freezeClock(PATH_NOW);
    const { goal, lessons, plan } = await pathGoalFixture();

    for (const lesson of lessons.slice(0, 2)) {
      // oxlint-disable-next-line no-await-in-loop -- One skip at a time, as a learner taps them.
      await expect(
        skippedStop({ goalId: goal.id, stopKey: `lesson:${lesson.id}` }),
      ).resolves.toMatchObject({ story: null });
    }

    await expect(readNext(goal.id)).resolves.toMatchObject({
      nextKey: `lesson:${lessons[2]?.id}`,
      stage: { lessonsTotal: 4, number: 1 },
    });

    const readRows = async () => {
      const rows = await listItems(plan.id);
      return rows.map(({ id, kind, status }) => [id, kind, status]);
    };

    const before = await readRows();

    await refreshGoalPath({ goalId: goal.id });

    await expect(readRows()).resolves.toStrictEqual(before);
  });

  it("keeps a fight once only the first of its stages was studied, after the last stage that shows", async () => {
    freezeClock(PATH_NOW);

    const { goal, items } = await pathGoalFixture({
      chapters: ["Maps", "Rivers", "Climate", "Empires", "Planets"].map((title) => ({
        lessons: 1,
        title,
      })),
    });

    const [first, ...skipped] = items.slice(0, 3);

    await settleItems({ ids: [foundRow(first).id] });

    for (const { lessonId } of skipped) {
      // oxlint-disable-next-line no-await-in-loop -- One skip at a time, as a learner taps them.
      await skippedStop({ goalId: goal.id, stopKey: `lesson:${lessonId}` });
    }

    const fight = { nextKey: "boss:3", stage: { number: 1 } };

    await expect(readNext(goal.id)).resolves.toMatchObject(fight);

    await refreshGoalPath({ goalId: goal.id });

    await expect(readNext(goal.id)).resolves.toMatchObject(fight);
  });

  it("keeps the next unit's call when a whole language unit is skipped", async () => {
    freezeClock(PATH_NOW);

    const { chapters, goal, lessons } = await pathGoalFixture({
      chapters: [
        { lessons: 2, title: "Café" },
        { lessons: 2, title: "Train" },
      ],
      goal: { kind: "language", targetLanguage: "es" },
    });

    await subscriptionFixture({ referenceId: goal.userId });

    for (const lesson of lessons.slice(0, 2)) {
      // oxlint-disable-next-line no-await-in-loop -- One skip at a time, as a learner taps them.
      await skippedStop({ goalId: goal.id, stopKey: `lesson:${lesson.id}` });
    }

    const train = await readNext(goal.id);

    expect(train.block.stops.map((stop) => stop.kind)).toStrictEqual(["lesson", "lesson", "call"]);

    const playOnPath = async ({ lesson, steps }: (typeof chapters)[number]["rows"][number]) => {
      const { opening } = await startedStop({ goalId: goal.id, stopKey: `lesson:${lesson.id}` });
      const sessionId = opening.kind === "lesson" ? opening.sessionId : undefined;
      await playLesson({ lessonId: lesson.id, sessionId, steps });
    };

    for (const row of pick(chapters, 1).rows) {
      // oxlint-disable-next-line no-await-in-loop -- The learner plays one lesson after the other.
      await playOnPath(row);
    }

    const callKey = train.block.stops.at(-1)?.key;

    await expect(readNext(goal.id)).resolves.toMatchObject({ nextKey: callKey });

    await refreshGoalPath({ goalId: goal.id });

    await expect(readNext(goal.id)).resolves.toMatchObject({ nextKey: callKey });
  });

  it("moves a call to the last unit left before it once its own is skipped, unless it's under way", async () => {
    freezeClock(PATH_NOW);

    const { goal, items, lessons, plan } = await pathGoalFixture({
      chapters: ["Greetings", "Shopping", "Ordering"].map((title) => ({ lessons: 2, title })),
      goal: { kind: "language", targetLanguage: "es" },
    });

    await subscriptionFixture({ referenceId: goal.userId });

    const [shopping, ordering] = [2, 4].map((index) => pick(items, index).chapterId);
    const callKey = `checkpoint:lesson:${pick(lessons, 4).id}`;

    const openCall = async () => {
      const { opening } = await startedStop({ goalId: goal.id, stopKey: callKey });
      const id = opening.kind === "checkpoint" ? opening.blockId : "";
      const block = foundRow(await db.query.studySessionBlocks.findFirst({ where: { id } }));
      return { id, unit: readBlockPayload(block).checkpoint?.unitCall?.chapterId };
    };

    const skip = async (indexes: readonly number[]) => {
      for (const index of indexes) {
        // oxlint-disable-next-line no-await-in-loop -- One skip at a time, as a learner taps them.
        await skippedStop({ goalId: goal.id, stopKey: `lesson:${pick(lessons, index).id}` });
      }
    };

    await expect(openCall()).resolves.toMatchObject({ unit: ordering });

    await skip([4, 5]);

    const moved = await openCall();

    expect(moved.unit).toBe(shopping);

    await refreshGoalPath({ goalId: goal.id });

    await expect(openCall()).resolves.toStrictEqual(moved);

    await db
      .update(tables.studySessionBlocks)
      .set({ startedAt: PATH_NOW })
      .where(eq(tables.studySessionBlocks.id, moved.id));

    await skip([2, 3]);
    await refreshGoalPath({ goalId: goal.id });

    await expect(openCall()).resolves.toStrictEqual(moved);

    const saved = await listItems(plan.id);

    expect(saved.find(({ kind }) => kind === "checkpoint")).toMatchObject({ chapterId: shopping });
  });

  it("counts a language's last call left as the goal's end once every stage past it is skipped", async () => {
    freezeClock(PATH_NOW);

    const { goal, items, lessons } = await pathGoalFixture({
      chapters: ["Greetings", "Numbers", "Café", "Market", "Station"].map((title) => ({
        lessons: 1,
        title,
      })),
      goal: { kind: "language", targetLanguage: "es" },
    });

    await Promise.all([
      subscriptionFixture({ referenceId: goal.userId }),
      // The first three units and the call after them.
      settleItems({ ids: items.slice(0, 4).map(({ id }) => id) }),
    ]);

    await expect(loadMilestoneCounts(goal.userId)).resolves.toMatchObject({ finalStages: 0 });

    for (const { id } of lessons.slice(3)) {
      // oxlint-disable-next-line no-await-in-loop -- One skip at a time, as a learner taps them.
      await skippedStop({ goalId: goal.id, stopKey: `lesson:${id}` });
    }

    await expect(loadMilestoneCounts(goal.userId)).resolves.toMatchObject({
      finalStages: 1,
      stages: 1,
    });
  });

  it("names the next exam block by the subject it teaches once a whole subject is skipped", async () => {
    freezeClock(PATH_NOW);

    const { goal, lessons } = await pathGoalFixture({
      chapters: ["History", "Law", "Ethics"].map((title) => ({ area: title, lessons: 3, title })),
      goal: { kind: "exam" },
    });

    for (const lesson of lessons.slice(0, 3)) {
      // oxlint-disable-next-line no-await-in-loop -- One skip at a time, as a learner taps them.
      await skippedStop({ goalId: goal.id, stopKey: `lesson:${lesson.id}` });
    }

    await expect(readNext(goal.id)).resolves.toMatchObject({
      block: { subject: "Law", title: "Law" },
    });
  });

  it("owes a fight again once its lessons are studied from the Library", async () => {
    freezeClock(PATH_NOW);

    const { chapters, goal, items } = await pathGoalFixture({
      chapters: ["Shares", "Bonds", "Funds", "Taxes", "Pensions"].map((title) => ({
        lessons: 1,
        title,
      })),
    });

    const course = await courseFixture({ isPublished: true, visibility: "public" });
    const firstFight = items.findIndex(({ kind }) => kind === "boss");

    await Promise.all([
      db
        .update(tables.chapters)
        .set({ homeCourseId: course.id })
        .where(matching.chapters({ id: { in: chapters.map(({ chapter }) => chapter.id) } })),
      settleItems({ ids: items.slice(0, firstFight + 1).map(({ id }) => id) }),
    ]);

    const later = chapters.slice(3).flatMap(({ rows }) => rows);

    for (const { lesson } of later) {
      // oxlint-disable-next-line no-await-in-loop -- One skip at a time, as a learner taps them.
      await skippedStop({ goalId: goal.id, stopKey: `lesson:${lesson.id}` });
    }

    for (const { lesson, steps } of later) {
      // oxlint-disable-next-line no-await-in-loop -- The learner plays one lesson after the other.
      await playLesson({ lessonId: lesson.id, steps });
    }

    await expect(claimCourseCertificate(goal.id)).resolves.toMatchObject({ status: "notFinished" });

    await expect(
      db.$count(tables.followUps, matching.followUps({ key: goal.id, kind: "refreshPath" })),
    ).resolves.toBe(1);

    await refreshGoalPath({ goalId: goal.id });

    await expect(readNext(goal.id)).resolves.toMatchObject({
      nextKey: "boss:5",
      stage: { end: { kind: "trickster", state: "todo" }, lessonsDone: 1, number: 5 },
    });
  });

  it("keeps a plan's only lesson, which its stop doesn't offer to skip", async () => {
    freezeClock(PATH_NOW);

    const { goal, lessons } = await pathGoalFixture({ chapters: [{ lessons: 1, title: "One" }] });
    const stopKey = `lesson:${pick(lessons, 0).id}`;
    const next = await readNext(goal.id);

    expect(next.block.stops[0]).toMatchObject({ canSkip: false, key: stopKey });

    await expect(
      skipStop({ goalId: goal.id, stopKey, timeZone: PATH_ZONE }),
    ).resolves.toMatchObject({ next: { nextKey: stopKey }, status: "changed" });
  });

  it("passes over a lesson that's under way with its stop, once however often it's sent", async () => {
    freezeClock(PATH_NOW);
    const { goal, lessons } = await pathGoalFixture();
    const stopKey = `lesson:${lessons[0]?.id}`;
    const { opening } = await startedStop({ goalId: goal.id, stopKey });
    const skip = () => skipStop({ goalId: goal.id, stopKey, timeZone: PATH_ZONE });
    const results = await Promise.all([skip(), skip()]);

    expect(results.map((result) => result.status).toSorted()).toStrictEqual(["changed", "skipped"]);

    await expect(skip()).resolves.toMatchObject({
      next: { nextKey: `lesson:${lessons[1]?.id}` },
      status: "changed",
    });

    await expect(
      db.query.studySessionBlocks
        .findFirst({ where: { id: opening.kind === "lesson" ? opening.blockId : "" } })
        .then(foundRow),
    ).resolves.toMatchObject({ status: "skipped" });
  });

  it("finishes a goal whose last stop it passes over, with the fight still open to win", async () => {
    freezeClock(PATH_NOW);

    const { goal, items } = await pathGoalFixture({ chapters: [{ lessons: 1, title: "One" }] });
    const fight = pick(items, 1);

    await settleItems({ ids: [pick(items, 0).id] });

    await expect(
      skippedStop({ goalId: goal.id, stopKey: `boss:${fight.stageId}` }),
    ).resolves.toMatchObject({
      next: { fights: [{ planItemId: fight.id }], status: "finished" },
      story: null,
    });
  });
});
