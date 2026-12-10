import { randomUUID } from "node:crypto";
import { request } from "@playwright/test";
import { expect, test } from "@zoonk/e2e/fixtures";
import { goalFixture } from "@zoonk/testing/fixtures/goals";
import {
  heldBackDraftFixture,
  libraryLessonFixture,
} from "@zoonk/testing/fixtures/library-lessons";
import {
  goalGenerationRunSchema,
  goalGenerationSchema,
  lessonGenerationSchema,
} from "../src/lib/openapi/schemas/content-generation";
import { generationResourceSchema } from "../src/lib/openapi/schemas/workflows";
import { createBearerLearner } from "./helpers/bearer";
import { readBody } from "./helpers/response";

test.describe("Content generation API", () => {
  let baseURL: string;

  test.beforeAll(() => {
    baseURL = process.env.E2E_BASE_URL ?? "";
  });

  test("requires a session for every content generation endpoint", async () => {
    const anonymous = await request.newContext({ baseURL });
    const lessonId = randomUUID();

    const responses = await Promise.all([
      anonymous.post(`/v1/library/lessons/${lessonId}/generations`),
      anonymous.get(`/v1/library/lessons/${lessonId}/readiness`),
      anonymous.post("/v1/me/generation-waits", {
        data: { contentKind: "lesson", milliseconds: 1200 },
      }),
      anonymous.post(`/v1/goals/${randomUUID()}/generations`),
      anonymous.get(`/v1/goals/${randomUUID()}/generations`),
    ]);

    expect(responses.map((response) => response.status())).toStrictEqual(responses.map(() => 401));

    await anonymous.dispose();
  });

  test("answers ready for a written lesson and replaces a run that stopped writing one", async () => {
    const { api } = await createBearerLearner({ baseURL, prefix: "content-generation" });
    const stoppedRunId = `wrun_${randomUUID()}`;

    const [written, abandoned] = await Promise.all([
      libraryLessonFixture({ contentStatus: "completed" }),
      libraryLessonFixture({ contentRunId: stoppedRunId, contentStatus: "running" }),
    ]);

    await expect(
      readBody({
        response: await api.post(`/v1/library/lessons/${written.id}/generations`),
        schema: lessonGenerationSchema,
      }),
    ).resolves.toStrictEqual({ generationId: null, status: "ready" });

    const replaced = await readBody({
      response: await api.post(`/v1/library/lessons/${abandoned.id}/generations`),
      schema: lessonGenerationSchema,
      status: 202,
    });

    expect(replaced.status).toBe("generating");
    expect(replaced.generationId).not.toBe(stoppedRunId);

    const missing = await api.post(`/v1/library/lessons/${randomUUID()}/generations`);

    expect(missing.status()).toBe(404);

    await api.dispose();
  });

  test("answers 409 for a lesson set aside after its last held-back draft", async () => {
    const { api } = await createBearerLearner({ baseURL, prefix: "content-set-aside" });

    const setAside = await libraryLessonFixture({
      contentStatus: "failed",
      heldBackDrafts: [heldBackDraftFixture(), heldBackDraftFixture(), heldBackDraftFixture()],
      setAsideAt: new Date(),
    });

    const response = await api.post(`/v1/library/lessons/${setAside.id}/generations`);

    expect(response.status()).toBe(409);
    await expect(response.json()).resolves.toMatchObject({ error: { code: "LESSON_SET_ASIDE" } });

    await api.dispose();
  });

  test("starts a goal's curriculum again for its owner only, and reports the run without a session", async () => {
    const [{ api, userId }, other] = await Promise.all([
      createBearerLearner({ baseURL, prefix: "goal-generation" }),
      createBearerLearner({ baseURL, prefix: "goal-generation-other" }),
    ]);

    const goal = await goalFixture({ userId });
    const goalRun = `/v1/goals/${goal.id}/generations`;

    await expect(
      readBody({ response: await api.get(goalRun), schema: goalGenerationRunSchema }),
    ).resolves.toStrictEqual({ generationId: null });

    const response = await api.post(goalRun);
    const generation = await readBody({ response, schema: goalGenerationSchema, status: 202 });
    const path = `/v1/generations/${encodeURIComponent(generation.generationId)}`;

    expect(generation).toMatchObject({ goalId: goal.id, kind: "curriculum" });
    expect(response.headers().location).toBe(`/v1/generations/${generation.generationId}`);

    await expect(
      readBody({ response: await api.get(goalRun), schema: goalGenerationRunSchema }),
    ).resolves.toStrictEqual({ generationId: generation.generationId });

    const [hidden, hiddenRun] = await Promise.all([
      other.api.post(goalRun),
      other.api.get(goalRun),
    ]);

    expect([hidden.status(), hiddenRun.status()]).toStrictEqual([404, 404]);

    const anonymous = await request.newContext({ baseURL });

    await expect(
      readBody({ response: await anonymous.get(path), schema: generationResourceSchema }),
    ).resolves.toMatchObject({ id: generation.generationId });

    const events = await fetch(`${baseURL}${path}/events`, { method: "HEAD" });

    expect(events.status).toBe(200);
    expect(events.headers.get("content-type")).toBe("text/event-stream");

    await Promise.all([api.dispose(), other.api.dispose(), anonymous.dispose()]);
  });

  test("starts an explain question's explanation again, not a curriculum", async () => {
    const [{ api, userId }, other] = await Promise.all([
      createBearerLearner({ baseURL, prefix: "explain-generation" }),
      createBearerLearner({ baseURL, prefix: "explain-generation-other" }),
    ]);

    const goal = await goalFixture({ kind: "explain", userId });

    const response = await api.post(`/v1/goals/${goal.id}/generations`);
    const generation = await readBody({ response, schema: goalGenerationSchema, status: 202 });

    expect(generation).toMatchObject({ goalId: goal.id, kind: "explanation" });
    expect(response.headers().location).toBe(`/v1/generations/${generation.generationId}`);

    const hidden = await other.api.post(`/v1/goals/${goal.id}/generations`);

    expect(hidden.status()).toBe(404);

    await expect(
      readBody({
        response: await api.get(`/v1/generations/${encodeURIComponent(generation.generationId)}`),
        schema: generationResourceSchema,
      }),
    ).resolves.toMatchObject({ id: generation.generationId });

    await Promise.all([api.dispose(), other.api.dispose()]);
  });
});
