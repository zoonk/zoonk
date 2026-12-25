import { db, foundRow } from "@zoonk/db";
import { userFixture } from "@zoonk/testing/fixtures/users";
import { countDatabaseStatements } from "@zoonk/testing/statement-counter";
import { describe, expect, it } from "vitest";
import { mockSession } from "../_test-utils/mock-session";
import { planLibraryFixture, unplannedGoalFixture } from "./_test-utils/plan-library";
import { createGoalPath } from "./create-goal-plan";
import { getGoalPath } from "./get-goal-plan";
import { refreshGoalPath } from "./refresh-goal-path";

describe("path stability", () => {
  it("keeps the saved path on repeat reads and a refresh with the same inputs", async () => {
    const [user, library] = await Promise.all([
      userFixture(),
      planLibraryFixture({ skills: [{ lessons: 3 }, { builds: 0, lessons: 2 }] }),
    ]);

    const { goal } = await unplannedGoalFixture({ userId: user.id });
    await createGoalPath({ goalId: goal.id, graph: library.graph });
    mockSession(user.id);

    const read = () =>
      db.query.plans
        .findFirst({
          where: { goalId: goal.id },
          with: { items: { orderBy: { position: "asc" } } },
        })
        .then(foundRow);

    const before = await read();

    const { result, writes } = await countDatabaseStatements(async () => {
      const first = await getGoalPath(goal.id);
      const second = await getGoalPath(goal.id);
      return { first, second };
    });

    expect(result.first).toStrictEqual(result.second);
    expect(result.first.status).toBe("ready");
    expect(writes).toBe(0);

    await expect(refreshGoalPath({ goalId: goal.id })).resolves.toStrictEqual({
      status: "unchanged",
    });

    await expect(read()).resolves.toStrictEqual(before);
  });
});
