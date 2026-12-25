import { request } from "@playwright/test";
import { readyLessonsResponseSchema } from "@zoonk/core/catalog/ready-lesson-contract";
import { onboardingMissionsResponseSchema } from "@zoonk/core/onboarding-missions/onboarding-missions-contract";
import { db, tables } from "@zoonk/db";
import { expect, test } from "@zoonk/e2e/fixtures";
import { goalFixture } from "@zoonk/testing/fixtures/goals";
import { openingCourseFixture } from "../../../packages/core/src/goals/_test-utils/opening-course";
import { createBearerLearner } from "./helpers/bearer";
import { readBody } from "./helpers/response";

const EVERY_MISSION = ["firstSteps", "studyTools", "practice", "courses", "languages", "exams"];

test.describe("Onboarding missions API", () => {
  let baseURL: string;

  test.beforeAll(() => {
    baseURL = process.env.E2E_BASE_URL ?? "";
  });

  test("reads, skips, restores and ends a learner's missions, and only with a session", async () => {
    const anonymous = await request.newContext({ baseURL });
    const { api, userId } = await createBearerLearner({ baseURL, prefix: "onboarding-missions" });

    await goalFixture({ planRevealedAt: null, userId });
    await db.insert(tables.onboardingMissions).values({ done: ["goal"], userId });

    const unsigned = await Promise.all([
      anonymous.get("/v1/onboarding-missions"),
      anonymous.post("/v1/onboarding-missions/skips", { data: { keys: ["exams"] } }),
      anonymous.delete("/v1/onboarding-missions/skips/exams"),
    ]);

    expect(unsigned.map((response) => response.status())).toStrictEqual([401, 401, 401]);

    const read = await readBody({
      response: await api.get("/v1/onboarding-missions"),
      schema: onboardingMissionsResponseSchema,
    });

    expect(read.onboardingMissions).toMatchObject({
      finished: [],
      next: { mission: "firstSteps", step: "personalize" },
    });

    const unknown = await api.post("/v1/onboarding-missions/skips", { data: { keys: ["nope"] } });

    expect(unknown.status()).toBe(400);

    const skipped = await readBody({
      response: await api.post("/v1/onboarding-missions/skips", { data: { keys: ["exams"] } }),
      schema: onboardingMissionsResponseSchema,
    });

    expect(skipped.onboardingMissions?.missions.at(-1)).toMatchObject({
      key: "exams",
      state: "skipped",
    });

    const restored = await readBody({
      response: await api.delete("/v1/onboarding-missions/skips/exams"),
      schema: onboardingMissionsResponseSchema,
    });

    expect(restored.onboardingMissions?.missions.at(-1)).toMatchObject({ state: "open" });

    const ended = await api.post("/v1/onboarding-missions/skips", {
      data: { keys: EVERY_MISSION },
    });

    expect(ended.status()).toBe(200);
    await expect(ended.json()).resolves.toStrictEqual({ onboardingMissions: null });

    const late = await api.delete("/v1/onboarding-missions/skips/exams");

    expect(late.status()).toBe(409);

    await Promise.all([anonymous.dispose(), api.dispose()]);
  });
});

test.describe("Ready lessons API", () => {
  let baseURL: string;

  test.beforeAll(() => {
    baseURL = process.env.E2E_BASE_URL ?? "";
  });

  test("lists written first lessons to anyone, finds them by title and checks its query", async () => {
    const anonymous = await request.newContext({ baseURL });
    const title = `Ready ${crypto.randomUUID()}`;
    const { chapters } = await openingCourseFixture({ language: "en", title });

    const found = await readBody({
      response: await anonymous.get(
        `/v1/ready-lessons?language=en&query=${encodeURIComponent(title)}`,
      ),
      schema: readyLessonsResponseSchema,
    });

    expect(found).toStrictEqual({
      lessons: [
        {
          course: expect.objectContaining({ title }),
          kind: "learn",
          lesson: { id: chapters[0]?.lessons[0]?.id, title: chapters[0]?.lessons[0]?.title },
        },
      ],
      nextCursor: null,
    });

    const refused = await Promise.all([
      anonymous.get("/v1/ready-lessons"),
      anonymous.get("/v1/ready-lessons?language=en&minutes=3"),
      anonymous.get(`/v1/ready-lessons?language=en&goalId=${crypto.randomUUID()}`),
    ]);

    expect(refused.map((response) => response.status())).toStrictEqual([400, 400, 401]);

    await anonymous.dispose();
  });
});
