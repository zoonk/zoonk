import { db, eq, foundRow, matching, tables } from "@zoonk/db";
import { attemptFixture } from "@zoonk/testing/fixtures/learner";
import { learningEventFixture } from "@zoonk/testing/fixtures/learning-events";
import { lessonSkillFixture } from "@zoonk/testing/fixtures/library-lessons";
import { playableLessonFixture } from "@zoonk/testing/fixtures/playable-lessons";
import { MS_PER_DAY } from "@zoonk/utils/date";
import { describe, expect, it } from "vitest";
import { freezeClock } from "../_test-utils/frozen-clock";
import { getSecondTakeIdentityKey } from "../library/second-takes/second-take-identity";
import { parsePlanSettings } from "../plans/path/plan-state";
import { readBlockPayload } from "../sessions/block-payload";
import { PATH_NOW, PATH_ZONE, pathGoalFixture, pick, settleItems } from "./_test-utils/path-goal";
import { playLesson, readNext, skippedStop, startedStop } from "./_test-utils/play-stop";
import { getGoalNext } from "./get-goal-next";
import { openStop, startStop } from "./start-stop";

const REDO_ID = "asked-again";
const REDO_KEY = `redo:${REDO_ID}`;

function daysAgo(days: number) {
  return new Date(PATH_NOW.getTime() - days * MS_PER_DAY);
}

function readRedos(goalId: string) {
  return db.query.plans
    .findFirst({ where: { goalId } })
    .then(foundRow)
    .then((plan) => parsePlanSettings(plan.settings).lessonRedos);
}

async function secondBlockFixture() {
  freezeClock(PATH_NOW);

  const fixture = await pathGoalFixture();

  await db
    .update(tables.planItems)
    .set({ completedAt: daysAgo(12), status: "done" })
    .where(matching.planItems({ id: { in: fixture.items.slice(0, 4).map((item) => item.id) } }));

  return { ...fixture, rows: fixture.chapters.flatMap((chapter) => chapter.rows) };
}

async function askToRedo({ lessonId, planId }: { lessonId: string; planId: string }) {
  const plan = foundRow(await db.query.plans.findFirst({ where: { id: planId } }));

  await db
    .update(tables.plans)
    .set({
      settings: {
        ...parsePlanSettings(plan.settings),
        lessonRedos: [{ from: "2026-09-30", id: REDO_ID, lessonId, minutes: 4, status: "pending" }],
      },
    })
    .where(eq(tables.plans.id, planId));
}

async function listStarted(lessonId: string) {
  const [active, claims] = await Promise.all([
    db.query.studySessionBlocks.findMany({ where: { lessonId, status: "active" } }),
    db.query.usageRecords.findMany({ where: { kind: "lessonStart", targetId: lessonId } }),
  ]);

  return { active, claims };
}

describe("a lesson the learner asked to redo", () => {
  it("is offered beside the block without taking its turn, and is done once it's studied again", async () => {
    const { goal, lessons, plan, rows } = await secondBlockFixture();
    const again = pick(lessons, 0);

    await askToRedo({ lessonId: again.id, planId: plan.id });

    const next = await readNext(goal.id);

    expect(next.nextKey).toBe(`lesson:${pick(lessons, 3).id}`);
    expect(next.stage).toMatchObject({ lessonsDone: 3, lessonsTotal: 9 });

    expect(next.returning).toMatchObject({
      canSkip: true,
      key: REDO_KEY,
      kind: "lesson",
      lessonId: again.id,
      status: "todo",
      title: again.title,
    });

    const { opening, stop } = await startedStop({ goalId: goal.id, stopKey: REDO_KEY });

    const block = foundRow(
      await db.query.studySessionBlocks.findFirst({
        where: { lessonId: again.id, session: { goalId: goal.id } },
      }),
    );

    expect(opening).toMatchObject({ kind: "lesson", lessonId: again.id });
    expect(stop).toMatchObject({ key: REDO_KEY, status: "active" });

    expect(readBlockPayload(block)).toMatchObject({
      lessonRedoId: REDO_ID,
      planItemId: null,
      returning: "asked",
    });

    await playLesson({ lessonId: again.id, steps: pick(rows, 0).steps });

    await expect(readNext(goal.id)).resolves.toMatchObject({
      nextKey: next.nextKey,
      returning: null,
      stage: { lessonsDone: 3 },
    });

    await expect(readRedos(goal.id)).resolves.toMatchObject([{ id: REDO_ID, status: "done" }]);
  });

  it("is gone once it's skipped, also for another tab that still shows it, and can't start once the ask is undone", async () => {
    const { goal, lessons, plan } = await secondBlockFixture();
    const start = { goalId: goal.id, stopKey: REDO_KEY, timeZone: PATH_ZONE };

    await askToRedo({ lessonId: pick(lessons, 0).id, planId: plan.id });
    await skippedStop(start);

    await expect(startStop(start)).resolves.toMatchObject({ status: "changed" });

    await expect(listStarted(pick(lessons, 0).id)).resolves.toStrictEqual({
      active: [],
      claims: [],
    });

    await expect(readNext(goal.id)).resolves.toMatchObject({ returning: null });
    await expect(openStop(start)).resolves.toMatchObject({ status: "changed" });

    await db
      .update(tables.plans)
      .set({ settings: { ...parsePlanSettings(plan.settings), lessonRedos: [] } })
      .where(eq(tables.plans.id, plan.id));

    await expect(startStop(start)).resolves.toMatchObject({
      next: { nextKey: `lesson:${pick(lessons, 3).id}` },
      status: "changed",
    });
  });

  it("is still offered once the goal is finished", async () => {
    const { goal, items, lessons, plan } = await secondBlockFixture();

    await settleItems({ ids: items.map((item) => item.id) });
    await askToRedo({ lessonId: pick(lessons, 0).id, planId: plan.id });

    await expect(getGoalNext({ goalId: goal.id })).resolves.toMatchObject({
      next: { returning: { key: REDO_KEY }, status: "finished" },
    });

    await expect(
      startStop({ goalId: goal.id, stopKey: REDO_KEY, timeZone: PATH_ZONE }),
    ).resolves.toMatchObject({ status: "started", stop: { key: REDO_KEY } });
  });
});

describe("a skill the learner keeps missing after going back to its lesson", () => {
  it("gets a lesson that teaches it another way: asked for when a block ends, then offered once", async () => {
    const { goal, lessons, rows, skills, user } = await secondBlockFixture();
    const skill = pick(skills, 0);
    const items = await db.query.items.findMany({ where: { skillId: skill.id } });

    await learningEventFixture({
      contentIds: { lessonId: pick(lessons, 0).id },
      endedAt: daysAgo(12),
      kind: "review",
      userId: user.id,
    });

    await Promise.all(
      items
        .slice(0, 2)
        .map((item, offset) =>
          attemptFixture({
            answeredAt: daysAgo(2 - offset),
            cause: "gap",
            evidence: "independent",
            isCorrect: false,
            itemId: item.id,
            skillId: skill.id,
            userId: user.id,
          }),
        ),
    );

    const key = `anotherWay:${skill.id}`;

    await expect(readNext(goal.id)).resolves.toMatchObject({ returning: null });

    for (const [index, lesson] of lessons.slice(3, 6).entries()) {
      // oxlint-disable-next-line no-await-in-loop -- One lesson at a time, as a learner studies them.
      await startedStop({ goalId: goal.id, stopKey: `lesson:${lesson.id}` });

      // oxlint-disable-next-line no-await-in-loop -- One lesson at a time, as a learner studies them.
      await playLesson({ lessonId: lesson.id, steps: pick(rows, index + 3).steps });
    }

    await skippedStop({ goalId: goal.id, stopKey: `practice:lesson:${pick(lessons, 3).id}` });

    await expect(
      db.query.followUps.findMany({ where: { kind: "writeSecondTake", userId: user.id } }),
    ).resolves.toMatchObject([{ input: { skillId: skill.id, userId: user.id } }]);

    const retake = await playableLessonFixture({
      lesson: {
        estimatedMinutes: 4,
        identityKey: getSecondTakeIdentityKey({ ownerId: null, skillId: skill.id }),
        title: "Shares, another way",
      },
      steps: ["explanation", "check"],
    });

    await lessonSkillFixture({ lessonId: retake.lesson.id, skillId: skill.id });

    const nextKey = `lesson:${pick(lessons, 6).id}`;

    await expect(readNext(goal.id)).resolves.toMatchObject({
      nextKey,
      returning: { key, lessonId: retake.lesson.id, title: "Shares, another way" },
    });

    await startedStop({ goalId: goal.id, stopKey: key });

    const block = foundRow(
      await db.query.studySessionBlocks.findFirst({
        where: { lessonId: retake.lesson.id, session: { goalId: goal.id } },
      }),
    );

    expect(readBlockPayload(block)).toMatchObject({
      returning: "anotherWay",
      skillIds: [skill.id],
    });

    await playLesson({ lessonId: retake.lesson.id, steps: retake.steps });

    await expect(readNext(goal.id)).resolves.toMatchObject({ nextKey, returning: null });
  });
});
