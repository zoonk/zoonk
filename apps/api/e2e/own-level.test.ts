import { randomUUID } from "node:crypto";
import { request } from "@playwright/test";
import { expect, test } from "@zoonk/e2e/fixtures";
import { goalFixture, planFixture } from "@zoonk/testing/fixtures/goals";
import { userFixture } from "@zoonk/testing/fixtures/users";
import { ownLevelChangeSchema } from "../src/lib/openapi/schemas/plan-change-results";
import { createAuthenticatedApiContext } from "./helpers/auth";

async function createGoal(userId: string) {
  const goal = await goalFixture({
    details: { level: "basic" },
    subjectIsDiscipline: true,
    title: "Percentages",
    userId,
  });

  await planFixture({ goalId: goal.id });
  return goal;
}

test.describe("Own level API", () => {
  let baseURL: string;

  test.beforeAll(() => {
    baseURL = process.env.E2E_BASE_URL ?? "";
  });

  test("needs a session and the learner's own goal", async () => {
    const [anonymous, { apiContext }, owner] = await Promise.all([
      request.newContext({ baseURL }),
      createAuthenticatedApiContext({ baseURL, prefix: "own-level-other" }),
      userFixture(),
    ]);

    const goal = await createGoal(owner.id);

    const [unauthorized, hidden, missing, invalid] = await Promise.all([
      anonymous.post(`/v1/goals/${goal.id}/plan/own-level`, { data: { audience: "practitioner" } }),
      apiContext.post(`/v1/goals/${goal.id}/plan/own-level`, {
        data: { audience: "practitioner" },
      }),
      apiContext.post(`/v1/goals/${randomUUID()}/plan/own-level`, {
        data: { audience: "practitioner" },
      }),
      apiContext.post(`/v1/goals/${goal.id}/plan/own-level`, { data: { audience: "expert" } }),
    ]);

    expect(
      [unauthorized, hidden, missing, invalid].map((response) => response.status()),
    ).toStrictEqual([401, 404, 404, 400]);

    await Promise.all([anonymous.dispose(), apiContext.dispose()]);
  });

  test("switches whom the lessons are written for", async () => {
    const { apiContext, user } = await createAuthenticatedApiContext({
      baseURL,
      prefix: "own-level",
    });

    const goal = await createGoal(user.id);

    const response = await apiContext.post(`/v1/goals/${goal.id}/plan/own-level`, {
      data: { audience: "practitioner", timeZone: "UTC" },
    });

    expect(response.status()).toBe(200);

    expect(ownLevelChangeSchema.parse(await response.json())).toMatchObject({
      audienceChange: {
        effect: { audience: { after: "practitioner", before: "general" } },
        status: "applied",
      },
      change: null,
      direction: "same",
      level: "basic",
      testOuts: [],
    });

    await apiContext.dispose();
  });
});
