import { type PlanItemStatus, db, eq, foundRow, tables } from "@zoonk/db";
import { lessonIconFixture } from "@zoonk/testing/fixtures/playable-lessons";
import { countDatabaseStatements } from "@zoonk/testing/statement-counter";
import { describe, expect, it } from "vitest";
import { freezeClock } from "../../_test-utils/frozen-clock";
import {
  PATH_NOW,
  PATH_ZONE,
  pathGoalFixture,
  pick,
  settleItems,
} from "../../stops/_test-utils/path-goal";
import { startStop } from "../../stops/start-stop";
import { getToday } from "../today/get-today";
import { getGoalStage } from "./get-goal-stage";
import { getGoalStages } from "./get-goal-stages";
import { getLearn } from "./get-learn";
import { learnViewSchema } from "./learn-contract";

type Fixture = Awaited<ReturnType<typeof pathGoalFixture>>;

async function readLearn(goalId: string) {
  const result = await getLearn({ goalId });

  if (result.status !== "ready") {
    throw new Error(`Expected Learn, got ${result.status}`);
  }

  return result.learn;
}

async function readStages(goalId: string) {
  const result = await getGoalStages({ goalId });

  if (result.status !== "ready") {
    throw new Error(`Expected the stages, got ${result.status}`);
  }

  return result.stages;
}

/** Settles the first `count` rows of the saved path, closers included. */
function settleFirst({ items }: Fixture, count: number, status?: PlanItemStatus) {
  return settleItems({ ids: items.slice(0, count).map(({ id }) => id), status });
}

async function coverLesson(id: string, cover: { coverLine?: string; setTitle?: string }) {
  const icon = await lessonIconFixture();

  await db
    .update(tables.lessons)
    .set({ ...cover, iconId: icon.id })
    .where(eq(tables.lessons.id, id))
    .returning()
    .then(foundRow);

  return icon;
}

describe(getLearn, () => {
  it("answers the stage, the road and what's next with at most one query more than Today, writing nothing", async () => {
    freezeClock(PATH_NOW);
    const fixture = await pathGoalFixture();
    const { goal, lessons } = fixture;
    await settleFirst(fixture, 1);

    const today = await countDatabaseStatements(() => getToday({ goalId: goal.id }));
    const learn = await countDatabaseStatements(() => getLearn({ goalId: goal.id }));

    expect(learn.writes).toBe(0);
    expect(learn.statements).toBeLessThanOrEqual(today.statements + 1);

    const view = await readLearn(goal.id);

    expect(learnViewSchema.parse(view)).toMatchObject({ userId: goal.userId });

    expect(view).toMatchObject({
      cover: "stop",
      finished: null,
      next: { key: `lesson:${pick(lessons, 1).id}`, line: pick(lessons, 1).description },
      progress: { done: 1, level: null, total: 9 },
      quiet: null,
      road: {
        current: { number: 1 },
        stages: [
          { closer: null, number: 1, state: "current", title: "How shares work" },
          { closer: null, number: 2, state: "todo", title: "How shares work" },
          {
            closer: { kind: "trickster", state: "todo", stopKey: "boss:3" },
            number: 3,
            state: "todo",
            title: "Picking dividend payers",
          },
        ],
        total: 3,
      },
      stage: { lessonsDone: 1, lessonsTotal: 2, number: 1, subject: null },
    });

    expect(view.stage?.stops.map(({ status }) => status)).toStrictEqual(["done", "todo"]);
  });

  it("names a stage by what's in it where its chapter has more than one, with its first lesson's picture and line", async () => {
    freezeClock(PATH_NOW);
    const { goal, lessons } = await pathGoalFixture();

    const icon = await coverLesson(pick(lessons, 0).id, {
      coverLine: "What you own after paying for one share, and what you don't.",
      setTitle: "Owning a piece",
    });

    await coverLesson(pick(lessons, 6).id, { setTitle: "Never shown" });

    const { next, road, stage } = await readLearn(goal.id);
    const picture = { smallUrl: icon.smallUrl, url: icon.url };

    expect(next).toMatchObject({
      line: "What you own after paying for one share, and what you don't.",
      picture,
      summary: pick(lessons, 0).description,
    });

    expect(stage).toMatchObject({ picture, title: "Owning a piece" });

    expect(road?.stages.map(({ title }) => title)).toStrictEqual([
      "Owning a piece",
      "How shares work",
      "Picking dividend payers",
    ]);

    await expect(getToday({ goalId: goal.id })).resolves.toMatchObject({
      today: {
        next: {
          block: { title: "Owning a piece" },
          following: { lessons: 4, title: "How shares work" },
        },
      },
    });
  });

  it("stands before the Trickster on his turn, with the stage's lessons done", async () => {
    freezeClock(PATH_NOW);
    const fixture = await pathGoalFixture();
    await settleFirst(fixture, 9);

    const { next, road, stage } = await readLearn(fixture.goal.id);

    expect(next).toMatchObject({ key: "boss:3", kind: "trickster" });
    expect(road?.current?.number).toBe(3);

    expect(road?.stages.at(-1)).toMatchObject({ closer: { state: "current" }, state: "done" });

    expect(stage).toMatchObject({ number: 3, state: "done" });
    expect(stage?.stops.map(({ kind }) => kind)).toStrictEqual(["lesson", "lesson", "lesson"]);
  });

  it("keeps the stage's lessons while a test takes the cover", async () => {
    freezeClock(PATH_NOW);

    const fixture = await pathGoalFixture({
      chapters: [{ area: "Law", lessons: 24, title: "Contracts" }],
      goal: { kind: "exam", targetDate: new Date("2027-06-01T00:00:00Z") },
    });

    const lessons = fixture.items.filter(({ kind }) => kind === "lesson");
    await settleFirst(fixture, fixture.items.indexOf(pick(lessons, 18)));

    const { next, road, stage } = await readLearn(fixture.goal.id);

    expect(next?.kind).toBe("test");
    expect(road?.current?.id).toBe(stage?.id);
    expect(stage).toMatchObject({ state: "current", subject: "Law" });
    expect(new Set(stage?.stops.map(({ kind }) => kind))).toStrictEqual(new Set(["lesson"]));
  });

  it("comes down to the next level once nothing is left, with the learner at the flag", async () => {
    freezeClock(PATH_NOW);
    const fixture = await pathGoalFixture();
    await settleFirst(fixture, fixture.items.length);

    await expect(readLearn(fixture.goal.id)).resolves.toMatchObject({
      cover: "finished",
      finished: { fights: [] },
      next: null,
      progress: { value: 1 },
      road: { current: null, total: 3 },
      stage: null,
    });
  });
});

describe(getGoalStages, () => {
  it("lists every stage in order with what's done, and how much of each of an exam's subjects is", async () => {
    freezeClock(PATH_NOW);

    const fixture = await pathGoalFixture({
      chapters: [
        { area: "Law", lessons: 4, title: "Contracts" },
        { area: "Math", lessons: 6, title: "Percentages" },
      ],
      goal: { kind: "exam", targetDate: new Date("2027-06-01T00:00:00Z") },
    });

    await settleFirst(fixture, 1);
    const { progress, stages, subjects } = await readStages(fixture.goal.id);

    expect(progress).toMatchObject({ done: 1, total: 10, value: 0.1 });

    expect(stages.map(({ number, state }) => [number, state])).toStrictEqual([
      [1, "current"],
      [2, "todo"],
      [3, "todo"],
      [4, "todo"],
    ]);

    expect(stages.at(-1)?.closer).toMatchObject({ kind: "trickster", state: "todo" });
    expect(subjects.map(({ name }) => name).toSorted()).toStrictEqual(["Law", "Math"]);
    expect(subjects.reduce((done, { progress: own }) => done + own.done, 0)).toBe(1);
  });

  it("names the modules of a plan with several, and nothing over the stages of a plan about one thing", async () => {
    freezeClock(PATH_NOW);

    const modules = await pathGoalFixture({
      chapters: [
        { area: "Charts", lessons: 3, title: "Bars" },
        { area: "Inference", lessons: 3, title: "Two means" },
      ],
    });

    const split = await readStages(modules.goal.id);

    expect(split.subjects.map(({ name }) => name).toSorted()).toStrictEqual([
      "Charts",
      "Inference",
    ]);

    expect(new Set(split.stages.map(({ subject }) => subject))).toStrictEqual(
      new Set(["Charts", "Inference"]),
    );

    const one = await readStages((await pathGoalFixture()).goal.id);

    expect(one.subjects).toStrictEqual([]);
    expect(one.stages.every(({ subject }) => subject === null)).toBe(true);
  });

  it("says a name once for neighbors ahead that share it, with their range, and never folds what's begun", async () => {
    freezeClock(PATH_NOW);

    const { goal, lessons } = await pathGoalFixture({
      chapters: [
        { lessons: 2, title: "Bars" },
        { lessons: 14, title: "Two means" },
      ],
    });

    const readRows = async () =>
      (await readStages(goal.id)).stages.map(({ closer, lastNumber, lessonsTotal, number }) => [
        `${number}-${lastNumber}`,
        lessonsTotal,
        closer?.kind ?? null,
      ]);

    await expect(readRows()).resolves.toStrictEqual([
      ["1-1", 2, null],
      ["2-3", 8, "trickster"],
      ["4-5", 6, "trickster"],
    ]);

    await startStop({
      goalId: goal.id,
      stopKey: `lesson:${pick(lessons, 13).id}`,
      timeZone: PATH_ZONE,
    });

    await coverLesson(pick(lessons, 6).id, { setTitle: "Reading a t-test" });

    await expect(readRows()).resolves.toStrictEqual([
      ["1-1", 2, null],
      ["2-2", 4, null],
      ["3-3", 4, "trickster"],
      ["4-4", 3, null],
      ["5-5", 3, "trickster"],
    ]);
  });

  it("says a name once for neighbors that are done too, never folds one with a lesson left, and tells what was known from what was studied", async () => {
    freezeClock(PATH_NOW);

    const { goal, items } = await pathGoalFixture({
      chapters: [
        { lessons: 2, title: "Bars" },
        { lessons: 8, title: "Two means" },
      ],
    });

    const lessonIds = items.filter(({ kind }) => kind === "lesson").map(({ id }) => id);

    const known = (count: number) =>
      settleItems({ ids: lessonIds.slice(0, count), status: "testedOut" });

    const readRows = async () =>
      (await readStages(goal.id)).stages.map((stage) => [
        `${stage.number}-${stage.lastNumber}`,
        stage.known ? "known" : stage.state,
        stage.lessonsDone,
      ]);

    await known(7);

    await expect(readRows()).resolves.toStrictEqual([
      ["1-1", "known", 2],
      ["2-2", "known", 4],
      ["3-3", "current", 1],
    ]);

    await known(10);
    await settleItems({ ids: lessonIds.slice(0, 1) });

    await expect(readRows()).resolves.toStrictEqual([
      ["1-1", "done", 2],
      ["2-3", "known", 8],
    ]);
  });

  it("gives nobody else's stages", async () => {
    await pathGoalFixture();
    const other = await pathGoalFixture({ signIn: false });

    await expect(getGoalStages({ goalId: other.goal.id })).resolves.toStrictEqual({
      status: "notFound",
    });
  });
});

describe(getGoalStage, () => {
  it("shows a stage ahead with its lessons free to start, and where the learner is", async () => {
    freezeClock(PATH_NOW);
    const { goal } = await pathGoalFixture();
    const ahead = pick((await readStages(goal.id)).stages, 2);

    const result = await getGoalStage({ goalId: goal.id, stageId: ahead.id });

    expect(result).toMatchObject({
      picked: {
        road: { current: { number: 1 } },
        stage: { id: ahead.id, number: 3, state: "todo", title: "Picking dividend payers" },
      },
      status: "ready",
    });

    const stops = result.status === "ready" ? result.picked.stage.stops : [];

    expect(stops.map(({ kind, status }) => [kind, status])).toStrictEqual([
      ["lesson", "todo"],
      ["lesson", "todo"],
      ["lesson", "todo"],
    ]);
  });

  it("finds no stage by an id the goal never gave, or in someone else's goal", async () => {
    freezeClock(PATH_NOW);
    const { goal } = await pathGoalFixture();
    const other = await pathGoalFixture({ signIn: false });

    await expect(getGoalStage({ goalId: goal.id, stageId: 999 })).resolves.toStrictEqual({
      status: "stageNotFound",
    });

    await expect(getGoalStage({ goalId: other.goal.id, stageId: 1 })).resolves.toStrictEqual({
      status: "notFound",
    });
  });
});
