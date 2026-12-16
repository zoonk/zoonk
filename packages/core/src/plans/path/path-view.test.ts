import { prisma } from "@zoonk/db";
import { examBlueprintFixture } from "@zoonk/testing/fixtures/sources";
import { userFixture } from "@zoonk/testing/fixtures/users";
import { countDatabaseStatements } from "@zoonk/testing/statement-counter";
import { describe, expect, it, vi } from "vitest";
import { freezeClock } from "../../_test-utils/frozen-clock";
import { session as sessionBoundary } from "../../_test-utils/test-boundaries";
import { seedPathPersonaCopy } from "../../seed/seed";
import { startedStop } from "../../sets/_test-utils/play-stop";
import { SET_NOW, setGoalFixture } from "../../sets/_test-utils/set-goal";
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

  it("reads the same path lesson totals before and after saving a dated plan's path", async () => {
    const { goalId, userId } = await seedPathPersonaCopy({
      copyKey: "read-path-view",
      email: "read-path-view@zoonk.test",
      persona: "stocks",
    });

    await prisma.plan.update({ data: { inputsKey: null }, where: { goalId } });
    sessionBoundary.getSession.mockResolvedValue({ user: { id: userId } });

    const before = await countDatabaseStatements(() => getGoalPath(goalId));

    expect(before.writes).toBe(0);

    if (before.result.status !== "ready") {
      throw new Error("The persona has no path to read.");
    }

    const fields = planPathFieldsSchema.parse(before.result.plan);

    expect(fields.numbers.total).toBeGreaterThan(fields.numbers.studied);
    expect(fields.examDate).toBeNull();
    expect(fields.phases.map(({ state }) => state)).toContain("current");

    await expect(refreshGoalPath({ goalId })).resolves.toStrictEqual({ status: "refreshed" });

    const after = await countDatabaseStatements(() => getGoalPath(goalId));

    expect(after.writes).toBe(0);
    expect(after.result).toMatchObject({ plan: { numbers: fields.numbers }, status: "ready" });
  });

  it("marks the open set's chapter current, past a lesson added earlier on the path", async () => {
    freezeClock();
    vi.setSystemTime(SET_NOW);

    const { goal, items, lessons, user } = await setGoalFixture({
      chapters: [
        { lessons: 2, title: "What a stock is" },
        { lessons: 3, phase: 1, title: "How trading works" },
      ],
    });

    sessionBoundary.getSession.mockResolvedValue({ user: { id: user.id } });

    await prisma.planItem.updateMany({
      data: { status: "done" },
      where: { id: { in: items.slice(0, 3).map((item) => item.id) } },
    });

    await startedStop({ goalId: goal.id, stopKey: `lesson:${lessons[2]?.id}` });

    // A lesson the learner added to the first chapter after the set opened.
    await prisma.planItem.update({ data: { status: "todo" }, where: { id: items[1]?.id } });

    const result = await getGoalPath(goal.id);

    if (result.status !== "ready") {
      throw new Error("Expected the goal's path");
    }

    expect(result.plan.currentPhase).toBe(1);

    expect(
      result.plan.phases.flatMap((phase) =>
        phase.chapters.map((chapter) => [chapter.title, chapter.state, chapter.cells]),
      ),
    ).toStrictEqual([
      ["What a stock is", "upcoming", null],
      ["How trading works", "current", ["next", "todo", "todo"]],
    ]);
  });
});
