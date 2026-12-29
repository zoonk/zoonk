import { request } from "@playwright/test";
import { expect, test } from "@zoonk/e2e/fixtures";
import { goalFixture, planFixture } from "@zoonk/testing/fixtures/goals";
import { learningProfileFixture } from "@zoonk/testing/fixtures/learning-profiles";
import { libraryLessonFixture } from "@zoonk/testing/fixtures/library-lessons";
import { createBearerLearner } from "./helpers/bearer";

const baseURL = process.env.E2E_BASE_URL ?? "";

async function studyingLearner(prefix: string) {
  const learner = await createBearerLearner({ baseURL, prefix });
  const goal = await goalFixture({ timezone: "UTC", title: "Photography", userId: learner.userId });

  const lesson = await libraryLessonFixture({
    description: "Why a white plate turns orange under a lamp, and how to fix it.",
  });

  await Promise.all([
    planFixture({ goalId: goal.id, items: [{ lessonId: lesson.id }] }),
    learningProfileFixture({ activeGoalId: goal.id, userId: learner.userId }),
  ]);

  return { ...learner, goal, lesson };
}

test.describe("Learn API", () => {
  test("requires authentication", async () => {
    const api = await request.newContext({ baseURL });
    const id = crypto.randomUUID();

    const statuses = await Promise.all(
      ["/v1/learn", "/v1/practice", `/v1/goals/${id}/stages`, `/v1/goals/${id}/stages/1`].map(
        async (path) => (await api.get(path)).status(),
      ),
    );

    expect(statuses).toStrictEqual([401, 401, 401, 401]);

    await api.dispose();
  });

  test("answers the stage the learner is in, all of them, and one by its id", async () => {
    const { api, goal, lesson } = await studyingLearner("learn-stages");

    const home = await api.get("/v1/learn?timeZone=UTC");

    expect(home.status(), await home.text()).toBe(200);

    const learn = await home.json();

    expect(learn).toMatchObject({
      cover: "stop",
      next: { key: `lesson:${lesson.id}`, line: lesson.description },
      progress: { done: 0, level: null, total: 1 },
      road: { current: { number: 1 }, total: 1 },
      stage: { number: 1, stops: [{ lessonId: lesson.id }] },
    });

    const all = await api.get(`/v1/goals/${goal.id}/stages`);

    expect(all.status(), await all.text()).toBe(200);

    await expect(all.json()).resolves.toMatchObject({
      goalId: goal.id,
      stages: [{ id: learn.stage.id, number: 1 }],
    });

    const one = await api.get(`/v1/goals/${goal.id}/stages/${learn.stage.id}?timeZone=UTC`);

    expect(one.status(), await one.text()).toBe(200);
    await expect(one.json()).resolves.toMatchObject({ stage: { id: learn.stage.id } });

    await api.dispose();
  });

  test("refuses a stage the goal never had, a malformed one and another learner's goal", async () => {
    const [mine, other] = await Promise.all([
      studyingLearner("learn-mine"),
      studyingLearner("learn-other"),
    ]);

    const read = async (path: string) => (await mine.api.get(`/v1/goals/${path}`)).status();

    await expect(read(`${mine.goal.id}/stages/999`)).resolves.toBe(404);
    await expect(read(`${mine.goal.id}/stages/first`)).resolves.toBe(400);
    await expect(read(`${other.goal.id}/stages`)).resolves.toBe(404);
    await expect(read(`${other.goal.id}/stages/1`)).resolves.toBe(404);

    await Promise.all([mine.api.dispose(), other.api.dispose()]);
  });

  test("answers what there is to practice in the learner's own goal only", async () => {
    const [mine, other] = await Promise.all([
      studyingLearner("practice-mine"),
      studyingLearner("practice-other"),
    ]);

    const practice = await mine.api.get("/v1/practice");

    expect(practice.status(), await practice.text()).toBe(200);

    await expect(practice.json()).resolves.toStrictEqual({
      calls: null,
      goalId: mine.goal.id,
      lessons: null,
      mindMaps: { count: 0 },
      mistakes: { count: 0 },
      mock: null,
    });

    const refused = await mine.api.get(`/v1/practice?goalId=${other.goal.id}`);

    expect(refused.status()).toBe(404);

    await Promise.all([mine.api.dispose(), other.api.dispose()]);
  });

  test("says the plan is still being built", async () => {
    const { api, userId } = await createBearerLearner({ baseURL, prefix: "learn-preparing" });
    const goal = await goalFixture({ timezone: "UTC", userId });

    await Promise.all([
      planFixture({ goalId: goal.id }),
      learningProfileFixture({ activeGoalId: goal.id, userId }),
    ]);

    const response = await api.get("/v1/learn?timeZone=UTC");

    expect(response.status()).toBe(409);

    await expect(response.json()).resolves.toMatchObject({
      error: { code: "PLAN_NOT_READY", details: { goal: { id: goal.id } } },
    });

    await api.dispose();
  });
});
