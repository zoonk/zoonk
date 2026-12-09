import { request } from "@playwright/test";
import { prisma } from "@zoonk/db";
import { expect, test } from "@zoonk/e2e/fixtures";
import { courseFixture } from "@zoonk/testing/fixtures/courses";
import { goalFixture, planFixture, suggestedGoalFixture } from "@zoonk/testing/fixtures/goals";
import { learningProfileFixture } from "@zoonk/testing/fixtures/learning-profiles";
import { userFixture } from "@zoonk/testing/fixtures/users";
import { suggestedGoalResultSchema } from "../src/lib/openapi/schemas/suggested-goals";
import { createBearerLearner } from "./helpers/bearer";

test.describe("Today API", () => {
  let baseURL: string;

  test.beforeAll(() => {
    baseURL = process.env.E2E_BASE_URL ?? "";
  });

  test.afterAll(async () => {
    await prisma.$disconnect();
  });

  test("requires authentication", async () => {
    const api = await request.newContext({ baseURL });

    const responses = await Promise.all([
      api.get("/v1/today"),
      api.patch(`/v1/me/suggested-goals/${crypto.randomUUID()}`, { data: { status: "accepted" } }),
    ]);

    expect(responses.map((response) => response.status())).toStrictEqual([401, 401]);

    await api.dispose();
  });

  test("asks a learner without a goal to start one", async () => {
    const { api } = await createBearerLearner({ baseURL, prefix: "today-no-goal" });
    const response = await api.get("/v1/today?timeZone=UTC");

    expect(response.status()).toBe(404);

    await expect(response.json()).resolves.toMatchObject({
      error: { code: "NO_ACTIVE_GOAL", details: { suggestedGoal: null } },
    });

    await api.dispose();
  });

  test("offers a returning learner's last course, answered once", async () => {
    const [{ api, userId }, stranger, course] = await Promise.all([
      createBearerLearner({ baseURL, prefix: "today-suggested" }),
      userFixture(),
      courseFixture({ isPublished: true, title: "Physics", visibility: "public" }),
    ]);

    const [suggestion, theirs] = await Promise.all([
      suggestedGoalFixture({ courseId: course.id, title: "Physics", userId }),
      suggestedGoalFixture({ userId: stranger.id }),
    ]);

    const today = await api.get("/v1/today?timeZone=UTC");

    await expect(today.json()).resolves.toMatchObject({
      error: {
        code: "NO_ACTIVE_GOAL",
        details: {
          suggestedGoal: {
            courseId: course.id,
            id: suggestion.id,
            status: "pending",
            title: "Physics",
          },
        },
      },
    });

    const answered = await api.patch(`/v1/me/suggested-goals/${suggestion.id}`, {
      data: { status: "accepted" },
    });

    expect(answered.status(), await answered.text()).toBe(200);

    expect(suggestedGoalResultSchema.parse(await answered.json())).toStrictEqual({
      suggestedGoal: {
        courseId: course.id,
        id: suggestion.id,
        status: "accepted",
        title: "Physics",
      },
    });

    const [again, others] = await Promise.all([
      api.patch(`/v1/me/suggested-goals/${suggestion.id}`, { data: { status: "dismissed" } }),
      api.patch(`/v1/me/suggested-goals/${theirs.id}`, { data: { status: "dismissed" } }),
    ]);

    expect([again.status(), others.status()]).toStrictEqual([409, 404]);

    await expect(again.json()).resolves.toMatchObject({
      error: { code: "SUGGESTED_GOAL_ALREADY_ANSWERED" },
    });

    const after = await api.get("/v1/today?timeZone=UTC");

    await expect(after.json()).resolves.toMatchObject({
      error: { details: { suggestedGoal: null } },
    });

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
