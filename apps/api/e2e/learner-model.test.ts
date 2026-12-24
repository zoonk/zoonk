import { randomUUID } from "node:crypto";
import { request } from "@playwright/test";
import { pathOnboardingViewSchema } from "@zoonk/core/view-models/onboarding/path-onboarding-contract";
import { closeDatabase, db, eq, matching, tables } from "@zoonk/db";
import { expect, test } from "@zoonk/e2e/fixtures";
import { goalFixture, planFixture } from "@zoonk/testing/fixtures/goals";
import { libraryChapterFixture } from "@zoonk/testing/fixtures/library-chapters";
import { libraryLessonFixture } from "@zoonk/testing/fixtures/library-lessons";
import {
  choiceItemContent,
  itemFixture,
  skillFixture,
  skillPrerequisiteFixture,
} from "@zoonk/testing/fixtures/skills";
import { userFixture } from "@zoonk/testing/fixtures/users";
import {
  placementAnswerResponseSchema,
  placementCompletionResponseSchema,
  placementResponseSchema,
} from "../src/lib/openapi/schemas/learner";
import { testOutSchema } from "../src/lib/openapi/schemas/test-out";
import { createAuthenticatedApiContext } from "./helpers/auth";
import { createGuest } from "./helpers/bearer";
import { tapOption } from "./helpers/choices";
import { readBody } from "./helpers/response";

const SKILLS = 4;
const TAPS_PER_SKILL = 3;
const ORDER_STEPS = ["First", "Second", "Third", "Fourth"];

async function createGoal(userId: string, testOut = false) {
  const [goal, chapter, skills] = await Promise.all([
    goalFixture({ userId }),
    libraryChapterFixture({ title: "Percentages" }),
    Promise.all(
      Array.from({ length: SKILLS }, (_, index) => skillFixture({ name: `Skill ${index + 1}` })),
    ),
  ]);

  await Promise.all([
    ...skills
      .slice(1)
      .map((skill, index) =>
        skillPrerequisiteFixture({ prerequisiteId: skills[index]?.id ?? "", skillId: skill.id }),
      ),
    planFixture({
      goalId: goal.id,
      items: skills.map((skill) => ({ chapterId: chapter.id, skillId: skill.id })),
    }),
  ]);

  const items = await Promise.all(
    skills.map((skill) => itemFixture({ content: choiceItemContent(), skillId: skill.id })),
  );

  if (testOut) {
    await Promise.all(
      skills.flatMap((skill) =>
        Array.from({ length: TAPS_PER_SKILL }, (_, index) =>
          itemFixture({
            content: {
              question: `Order the steps in example ${index + 1}`,
              reason: "The steps follow the numbered sequence.",
              steps: ORDER_STEPS,
            },
            format: "order",
            skillId: skill.id,
          }),
        ),
      ),
    );
  }

  return { chapter, goal, items, skills };
}

async function chapterSkillIds(goalId: string): Promise<string[]> {
  const items = await db.query.planItems.findMany({
    columns: { skillId: true },
    where: { plan: { goalId } },
  });

  return items.flatMap((item) => item.skillId ?? []);
}

test.describe("Learner model API", () => {
  let baseURL: string;

  test.beforeAll(() => {
    baseURL = process.env.E2E_BASE_URL ?? "";
  });

  test.afterAll(async () => {
    await closeDatabase();
  });

  test("requires authentication for every learner-model resource", async () => {
    const apiContext = await request.newContext({ baseURL });
    const goalId = randomUUID();

    const responses = await Promise.all([
      apiContext.get("/v1/me/mistakes"),
      apiContext.post(`/v1/me/mistakes/${randomUUID()}/lesson`),
      apiContext.get(`/v1/me/completed-lessons?goalId=${goalId}`),
      apiContext.get("/v1/me/mistake-practice"),
      apiContext.post(`/v1/me/mistakes/${randomUUID()}/answers`, {
        data: {
          answer: { selectedIndex: 0 },
          durationMs: 1000,
          itemId: randomUUID(),
          showing: "mistake:unknown:0",
        },
      }),
      apiContext.get(`/v1/goals/${goalId}/placement`),
      apiContext.post(`/v1/goals/${goalId}/placement/sittings`, { data: {} }),
      apiContext.patch(`/v1/goals/${goalId}/placement`, { data: { suggestion: "dismissed" } }),
      apiContext.post(`/v1/goals/${goalId}/placement/completion`, { data: {} }),
      apiContext.post(`/v1/goals/${goalId}/test-outs`, { data: { chapterId: randomUUID() } }),
      apiContext.get(`/v1/goals/${goalId}/test-outs/${randomUUID()}`),
      apiContext.post(`/v1/goals/${goalId}/test-outs/${randomUUID()}/answers`, {
        data: { answer: { selectedIndex: 0 }, durationMs: 1000, itemId: randomUUID() },
      }),
      apiContext.post(`/v1/goals/${goalId}/test-outs/${randomUUID()}/completions`),
    ]);

    expect(responses.map((response) => response.status())).toStrictEqual(responses.map(() => 401));

    await apiContext.dispose();
  });

  test("hides another learner's goal and validates ids", async () => {
    const [{ apiContext }, owner] = await Promise.all([
      createAuthenticatedApiContext({ baseURL, prefix: "learner-hidden" }),
      userFixture(),
    ]);

    const { goal } = await createGoal(owner.id);

    const [hidden, invalid] = await Promise.all([
      apiContext.get(`/v1/goals/${goal.id}/placement`),
      apiContext.get("/v1/goals/not-a-uuid/placement"),
    ]);

    expect(hidden.status()).toBe(404);
    expect(invalid.status()).toBe(400);

    await apiContext.dispose();
  });

  test("reads course placement before onboarding starts a sitting", async () => {
    const { apiContext, user } = await createAuthenticatedApiContext({
      baseURL,
      prefix: "learner-placement",
    });

    const { goal } = await createGoal(user.id);
    const response = await apiContext.get(`/v1/goals/${goal.id}/placement`);

    await expect(readBody({ response, schema: placementResponseSchema })).resolves.toMatchObject({
      answered: 0,
      attempt: null,
      next: null,
      started: false,
      status: "unavailable",
    });

    await apiContext.dispose();
  });

  test("starts writing the lesson the plan opens with once a guest finishes placement", async () => {
    const { guestApi, userId } = await createGuest(baseURL);
    const [{ goal }, lesson] = await Promise.all([createGoal(userId), libraryLessonFixture()]);

    await db
      .update(tables.planItems)
      .set({ lessonId: lesson.id })
      .where(matching.planItems({ plan: { goalId: goal.id }, position: 0 }));

    await readBody({
      response: await guestApi.post(`/v1/goals/${goal.id}/placement/completion`, {
        data: { fromScratch: true },
      }),
      schema: placementCompletionResponseSchema,
    });

    await expect
      .poll(() =>
        db.query.usageRecords.findMany({
          columns: { generated: true, targetId: true },
          where: { kind: "lessonStart", userId },
        }),
      )
      .toStrictEqual([{ generated: true, targetId: lesson.id }]);

    await guestApi.dispose();
  });

  test("shows an onboarding result after stopping a quick course test", async () => {
    const { apiContext, user } = await createAuthenticatedApiContext({
      baseURL,
      prefix: "quick-course-onboarding",
    });

    const { goal } = await createGoal(user.id, true);

    await db.update(tables.goals).set({ planRevealedAt: null }).where(eq(tables.goals.id, goal.id));

    const path = `/v1/goals/${goal.id}`;
    const begin = () => apiContext.post(`${path}/placement/sittings`, { data: {} });

    const opened = await begin();

    expect(JSON.stringify(await opened.json())).not.toMatch(/isCorrect|misconception|reason/u);

    const { attempt, next } = await readBody({ response: opened, schema: placementResponseSchema });

    if (!attempt || !next) {
      throw new Error("Expected a saved quick attempt");
    }

    const complete = () =>
      apiContext.post(`${path}/onboarding/answers`, {
        data: { attemptId: attempt.id, question: "placement" },
      });

    const premature = await complete();

    expect(premature.status()).toBe(422);

    await readBody({
      response: await apiContext.post(`${path}/placement/answers`, {
        data: {
          answer: { dontKnow: true },
          attemptId: attempt.id,
          durationMs: 1000,
          itemId: next.itemId,
        },
      }),
      schema: placementAnswerResponseSchema,
    });

    const finished = await readBody({
      response: await apiContext.post(`${path}/placement/completion`, {
        data: { answered: 1, attemptId: attempt.id, part: 1 },
      }),
      schema: placementCompletionResponseSchema,
    });

    expect(finished).toMatchObject({
      attempt: null,
      finish: { answered: 1, end: "stopped", lessonsSkipped: 0 },
      result: { lessonsSkipped: 0 },
    });

    await readBody({ response: await complete(), schema: pathOnboardingViewSchema });
    const retake = await readBody({ response: await begin(), schema: placementResponseSchema });

    expect(retake.attempt).toMatchObject({ answered: 0, questions: 8 });
    expect(retake.attempt?.id).not.toBe(attempt.id);

    await apiContext.dispose();
  });

  test("tests out a chapter the learner already knows, one saved answer at a time", async () => {
    const { apiContext, user } = await createAuthenticatedApiContext({
      baseURL,
      prefix: "learner-test-out",
    });

    const { chapter, goal } = await createGoal(user.id, true);
    const path = `/v1/goals/${goal.id}/test-outs`;

    const testOut = await readBody({
      response: await apiContext.post(path, { data: { chapterId: chapter.id } }),
      schema: testOutSchema,
    });

    const count = SKILLS * (1 + TAPS_PER_SKILL);

    expect(testOut).toMatchObject({ answered: 0, chapterId: chapter.id, generationId: null });
    expect(testOut.questions).toHaveLength(count);

    const sitting = `${path}/${testOut.id}`;

    for (const question of testOut.questions) {
      // oxlint-disable-next-line no-await-in-loop -- Each answer goes to the question the last one left next.
      const answered = await apiContext.post(`${sitting}/answers`, {
        data: {
          answer:
            question.format === "order"
              ? { order: ORDER_STEPS.map((step) => question.options.indexOf(step)) }
              : tapOption(question.options),
          durationMs: 6000,
          itemId: question.itemId,
        },
      });

      expect(answered.status()).toBe(200);
    }

    const finished = await readBody({
      response: await apiContext.post(`${sitting}/completions`),
      schema: testOutSchema,
    });

    const said = { correct: count, lessonsSkipped: SKILLS, passed: true, total: count };

    expect(finished).toMatchObject({ celebration: expect.any(Object), result: said });

    await expect(
      readBody({ response: await apiContext.get(sitting), schema: testOutSchema }),
    ).resolves.toMatchObject({
      celebration: null,
      result: {
        ...said,
        changeId: finished.result?.changeId,
        undone: false,
        week: { kind: "week" },
      },
    });

    await expect(
      db.$count(tables.usageRecords, eq(tables.usageRecords.userId, user.id)),
    ).resolves.toBe(0);

    await apiContext.dispose();
  });

  test("writes a chapter's missing test-out questions when the learner starts it", async () => {
    const [{ apiContext, user }, other] = await Promise.all([
      createAuthenticatedApiContext({ baseURL, prefix: "learner-test-out-write" }),
      createAuthenticatedApiContext({ baseURL, prefix: "learner-test-out-other" }),
    ]);

    const { chapter, goal } = await createGoal(user.id, true);
    const path = `/v1/goals/${goal.id}/test-outs`;

    const skillIds = await chapterSkillIds(goal.id);
    await db.delete(tables.items).where(matching.items({ skillId: { in: [...skillIds] } }));

    const writing = await apiContext.post(path, { data: { chapterId: chapter.id } });
    const started = await readBody({ response: writing, schema: testOutSchema, status: 202 });

    expect(started).toMatchObject({ generationId: expect.any(String), questions: [], total: 0 });
    expect(writing.headers().location).toBe(`/v1/generations/${started.generationId}`);

    await expect(
      db.$count(tables.usageRecords, matching.usageRecords({ kind: "assist", userId: user.id })),
    ).resolves.toBe(1);

    const hidden = await other.apiContext.post(path, { data: { chapterId: chapter.id } });

    expect(hidden.status()).toBe(404);

    const unseen = await other.apiContext.get(`${path}/${started.id}`);

    expect(unseen.status()).toBe(404);

    await Promise.all([apiContext.dispose(), other.apiContext.dispose()]);
  });
});
