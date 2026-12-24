import { request } from "@playwright/test";
import { closeDatabase } from "@zoonk/db";
import { expect, test } from "@zoonk/e2e/fixtures";
import { goalFixture, planFixture } from "@zoonk/testing/fixtures/goals";
import { learningProfileFixture } from "@zoonk/testing/fixtures/learning-profiles";
import { createBearerLearner } from "./helpers/bearer";

test.describe("Today API", () => {
  let baseURL: string;

  test.beforeAll(() => {
    baseURL = process.env.E2E_BASE_URL ?? "";
  });

  test.afterAll(async () => {
    await closeDatabase();
  });

  test("requires authentication", async () => {
    const api = await request.newContext({ baseURL });

    const response = await api.get("/v1/today");

    expect(response.status()).toBe(401);

    await api.dispose();
  });

  test("asks a learner without a goal to start one", async () => {
    const { api } = await createBearerLearner({ baseURL, prefix: "today-no-goal" });
    const response = await api.get("/v1/today?timeZone=UTC");

    expect(response.status()).toBe(404);

    await expect(response.json()).resolves.toMatchObject({ error: { code: "NO_ACTIVE_GOAL" } });

    await api.dispose();
  });

  test("says the plan is still being built instead of an empty day", async () => {
    const { api, userId } = await createBearerLearner({ baseURL, prefix: "today-preparing" });
    const goal = await goalFixture({ timezone: "UTC", title: "Quantum physics", userId });

    await Promise.all([
      planFixture({ goalId: goal.id }),
      learningProfileFixture({ activeGoalId: goal.id, userId }),
    ]);

    const response = await api.get("/v1/today?timeZone=UTC");

    expect(response.status()).toBe(409);

    await expect(response.json()).resolves.toMatchObject({
      error: {
        code: "PLAN_NOT_READY",
        details: { goal: { id: goal.id, title: "Quantum physics" } },
      },
    });

    await api.dispose();
  });

  test("refuses a paused goal's Today", async () => {
    const { api, userId } = await createBearerLearner({ baseURL, prefix: "today-paused" });
    const goal = await goalFixture({ status: "paused", timezone: "America/Sao_Paulo", userId });

    const response = await api.get(`/v1/today?goalId=${goal.id}&timeZone=UTC`);

    expect(response.status(), await response.text()).toBe(409);

    await api.dispose();
  });
});
