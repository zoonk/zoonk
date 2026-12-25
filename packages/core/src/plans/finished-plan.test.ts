import { db, matching, tables } from "@zoonk/db";
import { userFixture } from "@zoonk/testing/fixtures/users";
import { describe, expect, it } from "vitest";
import { mockSession } from "../_test-utils/mock-session";
import { planLibraryFixture, unplannedGoalFixture } from "./_test-utils/plan-library";
import { createGoalPath } from "./create-goal-plan";
import { getGoalPath } from "./get-goal-plan";

describe("finishing a path", () => {
  it("counts known and studied lessons and waits for the stage's fight", async () => {
    const [user, library] = await Promise.all([
      userFixture(),
      planLibraryFixture({ skills: [{ lessons: 2 }] }),
    ]);

    const { goal, plan } = await unplannedGoalFixture({ userId: user.id });
    await createGoalPath({ goalId: goal.id, graph: library.graph });
    mockSession(user.id);

    const [known, studied] = library.lessons;

    await db.transaction(async (tx) => {
      await tx
        .update(tables.planItems)
        .set({ status: "testedOut" })
        .where(matching.planItems({ lessonId: known!.id, planId: plan.id }));

      await tx
        .update(tables.planItems)
        .set({ completedAt: new Date(), status: "done" })
        .where(matching.planItems({ lessonId: studied!.id, planId: plan.id }));
    });

    await expect(getGoalPath(goal.id)).resolves.toMatchObject({
      plan: { numbers: { known: 1, studied: 1, total: 2 }, state: null },
      status: "ready",
    });

    await db
      .update(tables.planItems)
      .set({ completedAt: new Date(), status: "done" })
      .where(matching.planItems({ kind: "boss", planId: plan.id }));

    await expect(getGoalPath(goal.id)).resolves.toMatchObject({
      plan: { numbers: { known: 1, studied: 1, total: 2 }, state: "finished" },
      status: "ready",
    });
  });
});
