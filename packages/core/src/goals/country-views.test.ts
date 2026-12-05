import { prisma } from "@zoonk/db";
import { goalFixture } from "@zoonk/testing/fixtures/goals";
import { userFixture } from "@zoonk/testing/fixtures/users";
import { describe, expect, it } from "vitest";
import { mockSession } from "../_test-utils/mock-session";
import { getGoal } from "./get-goal";
import { updateGoal } from "./update-goal";

describe("country views", () => {
  it("shows the picked country and rebuild status while preserving its old plan", async () => {
    const user = await userFixture();

    const goal = await goalFixture({
      details: { countryDependent: true },
      language: "pt",
      userId: user.id,
    });

    mockSession(user.id);
    await updateGoal({ goalId: goal.id, input: { contentCountry: "PT" } });

    await expect(getGoal(goal.id)).resolves.toMatchObject({
      goal: {
        contentCountry: {
          code: "PT",
          editable: true,
          kind: "content",
          lessonVariety: { language: "pt", region: "BR" },
          name: "Portugal",
          rebuild: "preparing",
          source: "picked",
        },
        countryDependent: true,
        languageCountry: { code: "BR", name: "Brasil" },
      },
    });

    await prisma.followUp.updateMany({
      data: { failedAt: new Date() },
      where: { key: goal.id, userId: user.id },
    });

    await expect(getGoal(goal.id)).resolves.toMatchObject({
      goal: { contentCountry: { rebuild: "failed" } },
    });
  });
});
