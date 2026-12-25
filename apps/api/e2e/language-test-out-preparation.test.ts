import { db, eq, matching, tables } from "@zoonk/db";
import { expect, test } from "@zoonk/e2e/fixtures";
import { languageGoalFixture } from "@zoonk/testing/fixtures/language";
import { createAuthenticatedApiContext } from "./helpers/auth";

test("reopens the same preparing level test-out by sitting ID", async ({ baseURL }) => {
  if (!baseURL) {
    throw new Error("Expected the API server URL");
  }

  const { apiContext, user } = await createAuthenticatedApiContext({
    baseURL,
    prefix: "level-test-out-preparation",
  });

  const { goal, skills } = await languageGoalFixture({ userId: user.id });

  await db
    .update(tables.goals)
    .set({ details: { level: "B2" } })
    .where(eq(tables.goals.id, goal.id));

  await db
    .update(tables.skills)
    .set({ cefrLevel: "C1" })
    .where(matching.skills({ id: { in: skills.map(({ id }) => id) } }));

  const path = `/v1/goals/${goal.id}/test-outs`;
  const start = await apiContext.post(path, { data: { level: "C1" } });

  expect(start.status()).toBe(202);

  const opened = await start.json();

  expect(opened).toMatchObject({
    generationId: expect.any(String),
    id: expect.any(String),
    level: "C1",
    questions: [],
    result: null,
    total: 0,
  });

  const sittingPath = `${path}/${opened.id}`;
  const reopened = await apiContext.get(sittingPath);

  expect(await reopened.json()).toStrictEqual({ ...opened, generationId: null });

  const prematureFinish = await apiContext.post(`${sittingPath}/completions`);

  expect(prematureFinish.status()).toBe(404);

  await apiContext.dispose();
});
