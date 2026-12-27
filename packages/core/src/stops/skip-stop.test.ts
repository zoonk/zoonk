import { db, foundRow, matching, tables } from "@zoonk/db";
import { courseFixture } from "@zoonk/testing/fixtures/courses";
import { describe, expect, it } from "vitest";
import { freezeClock } from "../_test-utils/frozen-clock";
import { claimCourseCertificate } from "../certificates/claim-course-certificate";
import { refreshGoalPath } from "../plans/refresh-goal-path";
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
      next: { nextKey: `lesson:${lessons[1]?.id}`, stage: { lessonsDone: 0, lessonsTotal: 8 } },
      story: null,
    });

    await refreshGoalPath({ goalId: goal.id });

    const next = await readNext(goal.id);

    expect(next).toMatchObject({ nextKey: `lesson:${lessons[1]?.id}`, stage: { lessonsTotal: 8 } });

    expect(next.block.stops.map(({ lessonId }) => lessonId)).not.toContain(lessons[0]?.id);

    await expect(
      db.query.planItems.findFirst({ where: { id: foundRow(items).id } }).then(foundRow),
    ).resolves.toMatchObject({ status: "skipped" });
  });

  it("ends a block skipped whole with no practice to ask and no story to tell", async () => {
    freezeClock(PATH_NOW);
    const { goal, lessons, plan } = await pathGoalFixture();

    for (const lesson of lessons.slice(0, 3)) {
      // oxlint-disable-next-line no-await-in-loop -- One skip at a time, as a learner taps them.
      await expect(
        skippedStop({ goalId: goal.id, stopKey: `lesson:${lesson.id}` }),
      ).resolves.toMatchObject({ story: null });
    }

    await expect(readNext(goal.id)).resolves.toMatchObject({
      nextKey: `lesson:${lessons[3]?.id}`,
      stage: { lessonsTotal: 6 },
    });

    const readRows = async () => {
      const rows = await listItems(plan.id);
      return rows.map(({ id, kind, status }) => [id, kind, status]);
    };

    const before = await readRows();

    expect(before.filter(([, kind]) => kind === "practice")).toHaveLength(1);

    await refreshGoalPath({ goalId: goal.id });

    await expect(readRows()).resolves.toStrictEqual(before);
  });

  it("goes on to the next stage with no challenge once only one block of this one was studied", async () => {
    freezeClock(PATH_NOW);

    const { goal, items } = await pathGoalFixture({
      chapters: ["Maps", "Rivers", "Climate", "Empires", "Planets"].map((title) => ({
        lessons: 1,
        title,
      })),
    });

    const [first, practice, ...later] = items;
    const skipped = later.filter(({ kind, stage }) => kind === "lesson" && stage === first?.stage);

    await settleItems({ ids: [foundRow(first).id, foundRow(practice).id] });

    for (const { lessonId } of skipped) {
      // oxlint-disable-next-line no-await-in-loop -- One skip at a time, as a learner taps them.
      await skippedStop({ goalId: goal.id, stopKey: `lesson:${lessonId}` });
    }

    const nextStage = { nextKey: expect.stringMatching(/^lesson:/u), stage: { number: 2 } };

    await expect(readNext(goal.id)).resolves.toMatchObject(nextStage);

    await refreshGoalPath({ goalId: goal.id });

    await expect(readNext(goal.id)).resolves.toMatchObject(nextStage);
  });

  it("keeps the next unit's practice when a whole language unit is skipped", async () => {
    freezeClock(PATH_NOW);

    const { chapters, goal, lessons } = await pathGoalFixture({
      chapters: [
        { lessons: 2, title: "Café" },
        { lessons: 2, title: "Train" },
      ],
      goal: { kind: "language", targetLanguage: "es" },
    });

    for (const lesson of lessons.slice(0, 2)) {
      // oxlint-disable-next-line no-await-in-loop -- One skip at a time, as a learner taps them.
      await skippedStop({ goalId: goal.id, stopKey: `lesson:${lesson.id}` });
    }

    const train = await readNext(goal.id);

    expect(train.block.stops.map((stop) => stop.kind)).toStrictEqual([
      "lesson",
      "lesson",
      "practice",
    ]);

    const playOnPath = async ({ lesson, steps }: (typeof chapters)[number]["rows"][number]) => {
      const { opening } = await startedStop({ goalId: goal.id, stopKey: `lesson:${lesson.id}` });
      const sessionId = opening.kind === "lesson" ? opening.sessionId : undefined;
      await playLesson({ lessonId: lesson.id, sessionId, steps });
    };

    for (const row of pick(chapters, 1).rows) {
      // oxlint-disable-next-line no-await-in-loop -- The learner plays one lesson after the other.
      await playOnPath(row);
    }

    const practiceKey = train.block.stops.at(-1)?.key;

    await expect(readNext(goal.id)).resolves.toMatchObject({ nextKey: practiceKey });

    await refreshGoalPath({ goalId: goal.id });

    await expect(readNext(goal.id)).resolves.toMatchObject({ nextKey: practiceKey });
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

  it("owes a skipped stage's fight again once its lessons are studied from the Library", async () => {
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
      nextKey: expect.stringMatching(/^boss:/u),
      stage: { end: { kind: "trickster", state: "todo" }, lessonsDone: 2, number: 2 },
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

  it("passes over a practice, whose block then says what was studied in it", async () => {
    freezeClock(PATH_NOW);
    const { goal, items, lessons } = await pathGoalFixture();

    await settleItems({ ids: items.slice(0, 3).map(({ id }) => id) });

    const stopKey = `practice:lesson:${lessons[0]?.id}`;

    await expect(skippedStop({ goalId: goal.id, stopKey })).resolves.toMatchObject({
      next: { nextKey: `lesson:${lessons[3]?.id}` },
      story: { beats: [{ kind: "block", lessonsDone: 3, title: "How shares work" }] },
    });

    await refreshGoalPath({ goalId: goal.id });

    await expect(readNext(goal.id)).resolves.toMatchObject({ nextKey: `lesson:${lessons[3]?.id}` });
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
      skippedStop({ goalId: goal.id, stopKey: `boss:${fight.stage}` }),
    ).resolves.toMatchObject({
      next: { fights: [{ planItemId: fight.id }], status: "finished" },
      story: { beats: [{ kind: "block", nextKind: null }] },
    });
  });
});
