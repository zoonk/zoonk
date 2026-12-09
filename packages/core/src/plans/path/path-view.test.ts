import { countDatabaseStatements } from "@zoonk/testing/statement-counter";
import { describe, expect, it } from "vitest";
import { session as sessionBoundary } from "../../_test-utils/test-boundaries";
import { seedPersonaCopy } from "../../seed/seed";
import { getGoalPath } from "../get-goal-plan";
import { planPathFieldsSchema } from "../plan-path-view-contract";
import { refreshGoalPath } from "../refresh-goal-path";

describe(getGoalPath, () => {
  it("reads the same path lesson totals before and after saving a dated plan's path", async () => {
    const { goalId, userId } = await seedPersonaCopy({
      copyKey: "read-path-view",
      email: "read-path-view@zoonk.test",
      persona: "stocks",
    });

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
});
