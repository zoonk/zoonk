import { db, eq, tables } from "@zoonk/db";
import { examBlueprintFixture } from "@zoonk/testing/fixtures/sources";
import { userFixture } from "@zoonk/testing/fixtures/users";
import { countDatabaseStatements } from "@zoonk/testing/statement-counter";
import { describe, expect, it, vi } from "vitest";
import { freezeClock } from "../../_test-utils/frozen-clock";
import { session as sessionBoundary } from "../../_test-utils/test-boundaries";
import { seedPathPersonaCopy } from "../../seed/seed";
import {
  PATH_NOW,
  listItems,
  pathGoalFixture,
  pick,
  settleItems,
} from "../../stops/_test-utils/path-goal";
import { readNext } from "../../stops/_test-utils/play-stop";
import { unplannedGoalFixture } from "../_test-utils/plan-library";
import { getGoalPath } from "../get-goal-plan";
import { planPathFieldsSchema } from "../plan-path-view-contract";
import { refreshGoalPath } from "../refresh-goal-path";

describe(getGoalPath, () => {
  it("waits until the final day of a confirmed sitting has passed", async () => {
    const citation = { passage: "", sourceId: "notice" };

    const [user, blueprint] = await Promise.all([
      userFixture(),
      examBlueprintFixture({
        edition: {
          check: null,
          citations: [],
          dates: ["2030-10-27", "2030-11-03"].map((date, index) => ({
            citation,
            date,
            kind: "exam",
            label: `Day ${index + 1}`,
            startTime: null,
          })),
          noticeUrl: null,
          questionCount: 90,
          sourceHash: null,
          timeZone: "UTC",
          year: 2030,
        },
      }),
    ]);

    const { goal } = await unplannedGoalFixture({
      createdAt: new Date("2030-01-01"),
      examBlueprintId: blueprint.id,
      kind: "exam",
      targetDate: new Date("2030-10-27"),
      timezone: "America/New_York",
      userId: user.id,
    });

    sessionBoundary.getSession.mockResolvedValue({ user: { id: user.id } });
    vi.useFakeTimers({ toFake: ["Date"] });

    try {
      vi.setSystemTime(new Date("2030-11-04T04:59:59Z"));

      await expect(getGoalPath(goal.id)).resolves.toMatchObject({
        plan: { examDate: { date: "2030-10-27", over: false, overAt: "2030-11-04T05:00:00.000Z" } },
        status: "ready",
      });

      vi.setSystemTime(new Date("2030-11-04T05:00:00Z"));
      const after = await countDatabaseStatements(() => getGoalPath(goal.id));

      expect(after.writes).toBe(0);
      expect(after.result).toMatchObject({ plan: { examDate: { over: true } }, status: "ready" });
    } finally {
      vi.useRealTimers();
    }
  });

  it("reads the same path lesson totals before and after saving the path of an earlier release's plan", async () => {
    const { goalId, userId } = await seedPathPersonaCopy({
      copyKey: "read-path-view",
      email: "read-path-view@zoonk.test",
      persona: "stocks",
    });

    await db.update(tables.plans).set({ inputsKey: null }).where(eq(tables.plans.goalId, goalId));
    sessionBoundary.getSession.mockResolvedValue({ user: { id: userId } });

    const before = await countDatabaseStatements(() => getGoalPath(goalId));

    expect(before.writes).toBe(0);

    if (before.result.status !== "ready") {
      throw new Error("The persona has no path to read.");
    }

    const fields = planPathFieldsSchema.parse(before.result.plan);

    expect(fields.numbers.total).toBeGreaterThan(fields.numbers.studied);
    expect(fields.examDate).toBeNull();
    expect(fields.stages.map(({ state }) => state)).toContain("current");

    await expect(refreshGoalPath({ goalId })).resolves.toStrictEqual({ status: "refreshed" });

    const after = await countDatabaseStatements(() => getGoalPath(goalId));

    expect(after.writes).toBe(0);
    expect(after.result).toMatchObject({ plan: { numbers: fields.numbers }, status: "ready" });
  });

  it("lists every stop of the path in its order, and starts where Today does", async () => {
    freezeClock();
    vi.setSystemTime(PATH_NOW);

    const { goal, items, plan } = await pathGoalFixture({
      chapters: [
        { lessons: 7, title: "What a stock is" },
        { lessons: 9, title: "How trading works" },
      ],
    });

    await settleItems({ ids: items.slice(0, 5).map((item) => item.id) });
    await settleItems({ ids: [pick(items, 5).id], status: "skipped" });

    const result = await getGoalPath(goal.id);

    if (result.status !== "ready") {
      throw new Error("Expected the goal's path");
    }

    const { numbers, stages } = result.plan;

    const closers = stages.flatMap(({ chapters, end }) =>
      [...chapters.flatMap((chapter) => chapter.closers), end].map((closer) => closer?.planItemId),
    );

    const saved = await listItems(plan.id);

    expect(closers).toStrictEqual(saved.flatMap(({ id, kind }) => (kind === "lesson" ? [] : [id])));

    expect(
      stages.map(({ lessonsDone, lessonsTotal, number, state }) => [
        number,
        lessonsDone,
        lessonsTotal,
        state,
      ]),
    ).toStrictEqual([
      [1, 4, 9, "current"],
      [2, 0, 6, "upcoming"],
    ]);

    expect(numbers).toMatchObject({ studied: 4, total: 15 });

    const next = await readNext(goal.id);

    expect(next.nextKey).toBe(`lesson:${saved.find(({ status }) => status === "todo")?.lessonId}`);

    expect(next.stage).toStrictEqual({
      end: stages[0]?.end,
      lessonsDone: 4,
      lessonsTotal: 9,
      number: 1,
    });

    expect(
      stages.flatMap((stage) => stage.chapters.map(({ state, title }) => [title, state])),
    ).toStrictEqual([
      ["What a stock is", "current"],
      ["How trading works", "upcoming"],
      ["How trading works", "upcoming"],
    ]);

    expect(result.plan.skipped).toMatchObject({
      lessons: 1,
      rows: [{ key: `lesson:${pick(items, 5).lessonId}`, kind: "lesson", lessons: 1 }],
    });
  });

  it("counts a stage a test found known, and draws a lesson not written yet apart", async () => {
    freezeClock();
    vi.setSystemTime(PATH_NOW);

    const { goal, items } = await pathGoalFixture({
      chapters: [
        { lessons: 7, title: "What a stock is" },
        { lessons: 9, title: "How trading works" },
      ],
    });

    const lessons = items.filter((item) => item.kind === "lesson");
    const known = lessons.filter((item) => item.stage === 2);
    const unwritten = pick(lessons, 6);

    await settleItems({
      ids: items.filter((item) => item.stage === 2).map((item) => item.id),
      status: "testedOut",
    });

    await settleItems({ ids: [pick(lessons, 0).id] });

    await db
      .update(tables.planItems)
      .set({ chapterId: null, lessonId: null })
      .where(eq(tables.planItems.id, unwritten.id));

    const result = await getGoalPath(goal.id);

    if (result.status !== "ready") {
      throw new Error("Expected the goal's path");
    }

    const [first, second] = result.plan.stages;

    expect(second).toMatchObject({
      lessonsDone: known.length,
      lessonsKnown: known.length,
      lessonsTotal: known.length,
      state: "done",
    });

    expect(first?.lessonsKnown).toBeUndefined();

    expect(first?.chapters[0]?.cells).toStrictEqual([
      "done",
      "next",
      "todo",
      "todo",
      "todo",
      "todo",
      "writing",
    ]);
  });

  it("marks one place: a chapter while its practice is due, then the fight that ends the stage", async () => {
    freezeClock();
    vi.setSystemTime(PATH_NOW);

    const { goal, plan } = await pathGoalFixture({ chapters: [{ lessons: 9, title: "Stocks" }] });
    const saved = await listItems(plan.id);
    const idsOf = (kind: string) => saved.flatMap((item) => (item.kind === kind ? [item.id] : []));

    const readPlaces = async () => {
      const result = await getGoalPath(goal.id);
      const stage = result.status === "ready" ? result.plan.stages[0] : undefined;

      return { chapters: stage?.chapters.map(({ state }) => state), end: stage?.end?.state };
    };

    await settleItems({ ids: idsOf("lesson") });

    await expect(readPlaces()).resolves.toStrictEqual({ chapters: ["current"], end: "todo" });

    await settleItems({ ids: idsOf("practice") });

    await expect(readPlaces()).resolves.toStrictEqual({ chapters: ["done"], end: "todo" });
  });
});
