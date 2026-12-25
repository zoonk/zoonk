import { db, matching, tables } from "@zoonk/db";
import { goalFixture } from "@zoonk/testing/fixtures/goals";
import { userFixture } from "@zoonk/testing/fixtures/users";
import { describe, expect, it } from "vitest";
import { mockSession } from "../_test-utils/mock-session";
import { listCurrentUserGoalPaths } from "./list-current-user-goals";
import { updatePathGoal } from "./update-path-goal";

describe("country views", () => {
  it("shows the picked country and rebuild status while preserving its old plan", async () => {
    const user = await userFixture();

    const goal = await goalFixture({
      details: { countryDependent: true },
      language: "pt",
      userId: user.id,
    });

    mockSession(user.id);
    await updatePathGoal({ goalId: goal.id, input: { contentCountry: "PT" } });

    await expect(listCurrentUserGoalPaths()).resolves.toMatchObject({
      goals: [
        {
          contentCountry: {
            code: "PT",
            editable: true,
            kind: "content",
            name: "Portugal",
            source: "picked",
          },
          countryDependent: true,
          languageCountry: { code: "BR", name: "Brasil" },
          rebuild: "preparing",
        },
      ],
    });

    await db
      .update(tables.followUps)
      .set({ failedAt: new Date() })
      .where(matching.followUps({ key: goal.id, userId: user.id }));

    await expect(listCurrentUserGoalPaths()).resolves.toMatchObject({
      goals: [{ rebuild: "failed" }],
    });
  });
});
