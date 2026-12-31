import { db, eq, foundRow, tables } from "@zoonk/db";
import {
  studySessionBlockFixture,
  studySessionFixture,
} from "@zoonk/testing/fixtures/study-sessions";
import { countDatabaseStatements } from "@zoonk/testing/statement-counter";
import { describe, expect, it } from "vitest";
import { freezeClock } from "../../_test-utils/frozen-clock";
import { getStudyBlockStory } from "../../sessions/get-study-block-story";
import {
  PATH_NOW,
  PATH_TODAY,
  PATH_ZONE,
  listItems,
  pathGoalFixture,
  pick,
  settleItems,
} from "../../stops/_test-utils/path-goal";
import { playLesson, startedStop } from "../../stops/_test-utils/play-stop";
import { changeGoalPath } from "../change-goal-plan";
import { refreshGoalPath } from "../refresh-goal-path";
import { decidePathChange } from "./decide-path-change";
import { loadPathItems } from "./path-items";
import { listStageGroups, listStages } from "./stages";

const OLD_KEY = "stages:0a1b2c3d";

/** Six stages of four, with a fight after every third. */
const CHAPTERS = ["Contracts", "Property", "Torts", "Evidence", "Appeals", "Ethics"].map(
  (title) => ({ area: title, lessons: 4, title }),
);

/** A path saved before stages got short, with the ids the migration gave them. */
async function savedWithLongStages(goalKind: "exam" | "learn" = "learn") {
  const fixture = await pathGoalFixture({ chapters: CHAPTERS, goal: { kind: goalKind } });
  const { plan } = fixture;

  await db.delete(tables.planItems).where(eq(tables.planItems.planId, plan.id));

  const lessons = fixture.items.filter(({ kind }) => kind === "lesson");
  const bosses = fixture.items.filter(({ kind }) => kind === "boss");

  const stageIds = [3, 4, 1, 5, 6, 2];

  const staged = lessons.map((row, index) => ({
    ...row,
    stageId: pick(stageIds, Math.floor(index / 4)),
  }));

  const rows = [1, 2].flatMap((stageId) => [
    ...staged.slice((stageId - 1) * 12, stageId * 12),
    { ...pick(bosses, stageId - 1), stageId },
  ]);

  await db.insert(tables.planItems).values(rows.map((row, position) => ({ ...row, position })));

  await db
    .update(tables.plans)
    .set({ inputsKey: OLD_KEY, lastStage: 2 })
    .where(eq(tables.plans.id, plan.id));

  return { ...fixture, items: await listItems(plan.id) };
}

/** Five units of two lessons, with a call after each, as paths had then. */
async function languageSavedWithLongStages() {
  const fixture = await pathGoalFixture({
    chapters: ["Greetings", "Numbers", "Café", "Market", "Station"].map((title) => ({
      lessons: 2,
      title,
    })),
    goal: { kind: "language", targetLanguage: "es" },
  });

  const { plan } = fixture;
  const lessons = fixture.items.filter(({ kind }) => kind === "lesson");
  await db.delete(tables.planItems).where(eq(tables.planItems.planId, plan.id));

  const rows = fixture.chapters.flatMap(({ chapter }, unit) => {
    const own = lessons.filter(({ chapterId }) => chapterId === chapter.id);
    const stageId = pick([3, 4, 1, 5, 2], unit);

    const call = {
      chapterId: chapter.id,
      facts: { firstLessonKey: `lesson:${own[0]?.lessonId}`, unitCall: { minutes: 3 } },
      kind: "checkpoint" as const,
      planId: plan.id,
      titleSnapshot: "",
    };

    return [...own, call].map((row) => ({ ...row, stageId }));
  });

  await db.insert(tables.planItems).values(rows.map((row, position) => ({ ...row, position })));

  await db
    .update(tables.plans)
    .set({ inputsKey: OLD_KEY, lastStage: 2 })
    .where(eq(tables.plans.id, plan.id));

  return fixture;
}

async function readShape(goalId: string) {
  const items = (await loadPathItems({ goalId })) ?? [];

  return listStageGroups(listStages(items)).map(({ closer, stages }) => ({
    closer: closer?.key,
    stages: stages.map(({ id, lessons }) => [id, lessons.length]),
  }));
}

describe("a path saved before stages got short", () => {
  it("reads what's begun in short stages whose fight keeps its key", async () => {
    freezeClock(PATH_NOW);
    const { goal, items } = await savedWithLongStages();
    await settleItems({ ids: [pick(items, 0).id] });

    const [first, second] = await readShape(goal.id);

    expect(first).toStrictEqual({
      closer: "boss:1",
      stages: [
        [3, 4],
        [4, 4],
        [1, 4],
      ],
    });

    expect(second).toMatchObject({
      closer: "boss:2",
      stages: [
        [5, 4],
        [6, 4],
        [2, 4],
      ],
    });
  });

  it("keeps the stage an exam's learner is in and the topic of the next, and opens every topic after it with a short one", async () => {
    freezeClock(PATH_NOW);
    const { goal, items, plan } = await savedWithLongStages("exam");
    await settleItems({ ids: [pick(items, 0).id] });

    await refreshGoalPath({ goalId: goal.id });

    const stages = (await readShape(goal.id)).flatMap((group) => group.stages);
    const lessons = (await listItems(plan.id)).filter(({ kind }) => kind === "lesson");
    const topics = lessons.slice(0, 4 + 6 * 2).map(({ skillId }) => skillId);

    expect(stages.slice(0, 2)).toStrictEqual([
      [3, 4],
      [4, 2],
    ]);

    expect(stages.slice(2, 8).map(([, size]) => size)).toStrictEqual([2, 2, 2, 2, 2, 2]);
    expect(new Set(topics).size).toBe(CHAPTERS.length);
  });

  it("keeps a won fight and a begun group where they are, and cuts the rest again once", async () => {
    freezeClock(PATH_NOW);
    const { goal, items, plan } = await savedWithLongStages();
    const won = pick(items, 12);

    await settleItems({ ids: items.slice(0, 13).map(({ id }) => id) });

    await expect(refreshGoalPath({ goalId: goal.id })).resolves.toMatchObject({
      status: "refreshed",
    });

    const saved = await listItems(plan.id);

    expect(saved.find(({ id }) => id === won.id)).toMatchObject({
      kind: "boss",
      stageId: 1,
      status: "done",
    });

    expect(saved.slice(0, 12).map(({ stageId }) => stageId)).toStrictEqual([
      3, 3, 3, 3, 4, 4, 4, 4, 1, 1, 1, 1,
    ]);

    await expect(readShape(goal.id)).resolves.toHaveLength(2);

    await expect(refreshGoalPath({ goalId: goal.id })).resolves.toMatchObject({
      status: "unchanged",
    });
  });

  it("shows a language learner a call after every third stage, and saves it with their next start", async () => {
    freezeClock(PATH_NOW);
    const { goal, lessons, plan } = await languageSavedWithLongStages();
    const readCalls = async () => (await readShape(goal.id)).map(({ stages }) => stages.length);

    const read = await countDatabaseStatements(readCalls);

    expect(read).toMatchObject({ result: [3, 2], writes: 0 });

    const countCalls = async () => {
      const items = await listItems(plan.id);
      return items.filter(({ kind }) => kind === "checkpoint").length;
    };

    await expect(countCalls()).resolves.toBe(5);

    await startedStop({ goalId: goal.id, stopKey: `lesson:${pick(lessons, 0).id}` });

    await expect(countCalls()).resolves.toBe(2);
    await expect(readCalls()).resolves.toStrictEqual([3, 2]);
  });

  it("ends its stage with a lesson the learner had open while the release went out", async () => {
    freezeClock(PATH_NOW);
    const { chapters, goal, items } = await savedWithLongStages();
    const [lesson] = chapters.flatMap(({ rows }) => rows);
    await settleItems({ ids: items.slice(1, 4).map(({ id }) => id) });

    const session = await studySessionFixture({
      goalId: goal.id,
      localDate: PATH_TODAY,
      userId: goal.userId,
    });

    const block = await studySessionBlockFixture({
      lessonId: lesson?.lesson.id,
      payload: { planItemId: pick(items, 0).id },
      sessionId: session.id,
      startedAt: PATH_NOW,
      status: "active",
    });

    await playLesson({
      lessonId: lesson?.lesson.id ?? "",
      sessionId: session.id,
      steps: lesson?.steps ?? [],
    });

    await expect(
      getStudyBlockStory({ blockId: block.id, sessionId: session.id, timeZone: PATH_ZONE }),
    ).resolves.toMatchObject({
      story: { beats: expect.arrayContaining([expect.objectContaining({ kind: "block" })]) },
    });
  });

  it("brings a subject back into the stages it was in", async () => {
    freezeClock(PATH_NOW);
    const { goal, items } = await savedWithLongStages();
    await settleItems({ ids: [pick(items, 0).id] });
    const before = await readShape(goal.id);
    const [law] = CHAPTERS.slice(1);

    const applied = await changeGoalPath({
      goalId: goal.id,
      input: { operations: [{ areas: [law?.area ?? ""], kind: "skipAreas" }] },
    });

    const change = foundRow(applied.status === "applied" ? applied.change : null);

    await expect(
      decidePathChange({ changeId: change.id, decision: { status: "undone" }, goalId: goal.id }),
    ).resolves.toMatchObject({ status: "updated" });

    const [first] = await readShape(goal.id);

    expect(first?.closer).toBe("boss:1");
    expect(first?.stages.map(([, lessons]) => lessons)).toStrictEqual([4, 4, 4]);
    expect(first?.stages.at(0)).toStrictEqual(before[0]?.stages[0]);
    expect(first?.stages.at(-1)).toStrictEqual(before[0]?.stages.at(-1));
  });
});
