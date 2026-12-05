import { randomUUID } from "node:crypto";
import { type APIRequestContext, request } from "@playwright/test";
import {
  lessonStepCheckResultSchema,
  libraryLessonCompletionSchema,
  libraryLessonOpenedSchema,
  libraryLessonRunSchema,
} from "@zoonk/core/lesson-player/contract";
import { completionStorySchema } from "@zoonk/core/sessions/completion-story-contract";
import { prisma } from "@zoonk/db";
import { expect, test } from "@zoonk/e2e/fixtures";
import { goalFixture, planFixture } from "@zoonk/testing/fixtures/goals";
import { playableLessonFixture } from "@zoonk/testing/fixtures/playable-lessons";
import {
  studySessionBlockFixture,
  studySessionFixture,
} from "@zoonk/testing/fixtures/study-sessions";
import { usageRecordsFixture } from "@zoonk/testing/fixtures/usage";
import { playableLibraryLessonResponseSchema } from "../src/lib/openapi/schemas/library-lessons";
import { createBearerLearner, createGuest } from "./helpers/bearer";
import { readBody } from "./helpers/response";

const LESSON_STEPS = ["hook", "explanation", "check", "typedAnswer", "summary"] as const;
const RIGHT_TYPED = "It shows where the electron is likely to be";
const OVERNIGHT_MS = 36_000_000;

function stepId(steps: { id: string; kind: string }[], kind: string): string {
  return steps.find((step) => step.kind === kind)?.id ?? "";
}

async function startRun({ api, lessonId }: { api: APIRequestContext; lessonId: string }) {
  const run = await readBody({
    response: await api.post(`/v1/library/lessons/${lessonId}/starts`, {
      data: { timeZone: "America/Sao_Paulo" },
    }),
    schema: libraryLessonRunSchema,
    status: 201,
  });

  return run.runId;
}

function check({
  answer,
  api,
  durationMs = 4000,
  runId,
  step,
}: {
  answer: object;
  api: APIRequestContext;
  durationMs?: number;
  runId: string;
  step: string;
}) {
  return api.post(`/v1/steps/${step}/checks`, {
    data: { answer, durationMs, runId, timeZone: "America/Sao_Paulo" },
  });
}

test.describe("Library lessons API", () => {
  let baseURL: string;

  test.beforeAll(() => {
    baseURL = process.env.E2E_BASE_URL ?? "";
  });

  test("shares the rolling lesson boundary across concurrent starts and returns its next eligible instant", async () => {
    const [{ api, userId }, first, second] = await Promise.all([
      createBearerLearner({ baseURL, prefix: "rolling-lessons" }),
      playableLessonFixture({ steps: ["check"] }),
      playableLessonFixture({ steps: ["check"] }),
    ]);

    const claimedAt = new Date(Date.now() - 24 * 60 * 60 * 1000);
    const availableAt = new Date(claimedAt.getTime() + 30 * 24 * 60 * 60 * 1000).toISOString();
    await usageRecordsFixture({ count: 19, createdAt: claimedAt, kind: "lessonStart", userId });

    const starts = await Promise.all(
      [first, second].map(({ lesson }) =>
        api.post(`/v1/library/lessons/${lesson.id}/starts`, { data: { timeZone: "UTC" } }),
      ),
    );

    expect(
      starts.map((response) => response.status()).toSorted((left, right) => left - right),
    ).toStrictEqual([201, 402]);

    const refused = starts.find((response) => response.status() === 402);

    expect(await refused?.json()).toMatchObject({
      error: {
        code: "USAGE_LIMIT_REACHED",
        details: {
          limit: {
            availableAt,
            limit: 20,
            period: "rolling30Days",
            resource: "lessonStart",
            tier: "free",
          },
        },
      },
    });

    const admittedIndex = starts.findIndex((response) => response.status() === 201);
    const admitted = [first, second][admittedIndex];

    expect(admitted).toBeDefined();

    const replay = await api.post(`/v1/library/lessons/${admitted?.lesson.id}/starts`, {
      data: { timeZone: "UTC" },
    });

    expect(replay.status()).toBe(201);

    const allowance = await api.get("/v1/me/allowance");
    const body = await allowance.json();

    expect(body.items).toContainEqual(
      expect.objectContaining({
        availableAt,
        kind: "lessonStart",
        remaining: 0,
        rollingLimit: 20,
        usedLast30Days: 20,
      }),
    );

    const lessonEntry = body.items.find((item: { kind: string }) => item.kind === "lessonStart");

    expect(lessonEntry).not.toHaveProperty("monthlyLimit");
    expect(lessonEntry).not.toHaveProperty("usedThisMonth");

    await usageRecordsFixture({
      count: 5,
      createdAt: new Date(claimedAt.getTime() - 24 * 60 * 60 * 1000),
      kind: "lessonStart",
      userId,
    });

    const refusedLesson = [first, second][
      starts.findIndex((response) => response.status() === 402)
    ];

    const stillRefused = await api.post(`/v1/library/lessons/${refusedLesson?.lesson.id}/starts`, {
      data: {},
    });

    expect(stillRefused.status()).toBe(402);

    expect(await stillRefused.json()).toMatchObject({
      error: { details: { limit: { availableAt, period: "rolling30Days" } } },
    });

    const overflow = await api.get("/v1/me/allowance");
    const overflowBody = await overflow.json();

    expect(overflowBody.items).toContainEqual(
      expect.objectContaining({
        availableAt,
        kind: "lessonStart",
        remaining: 0,
        rollingLimit: 20,
        usedLast30Days: 25,
      }),
    );

    await api.dispose();
  });

  test("combines an exact block opening with the run and returns an alternative with no run", async () => {
    const [{ api, userId }, { lesson }] = await Promise.all([
      createBearerLearner({ baseURL, prefix: "combined-start" }),
      playableLessonFixture({ steps: ["check"] }),
    ]);

    const session = await studySessionFixture({ userId });

    const block = await studySessionBlockFixture({
      kind: "learn",
      lessonId: lesson.id,
      sessionId: session.id,
    });

    const target = { blockId: block.id, kind: "block" };

    const run = await readBody({
      response: await api.post(`/v1/library/lessons/${lesson.id}/starts`, {
        data: { opening: { target }, timeZone: "UTC" },
      }),
      schema: libraryLessonRunSchema,
      status: 201,
    });

    expect(run.sessionId).toBe(session.id);

    await prisma.studySessionBlock.update({
      data: { status: "completed" },
      where: { id: block.id },
    });

    const opened = await readBody({
      response: await api.post(`/v1/library/lessons/${lesson.id}/starts`, {
        data: { opening: { target }, timeZone: "UTC" },
      }),
      schema: libraryLessonOpenedSchema,
    });

    expect(opened).toStrictEqual({
      opening: { blockId: null, kind: "session", sessionId: session.id },
      status: "opened",
    });

    await expect(
      prisma.usageRecord.count({ where: { kind: "lessonStart", targetId: lesson.id, userId } }),
    ).resolves.toBe(1);

    await api.dispose();
  });

  test("sends a public lesson's screens only with a session, a guest's included", async () => {
    const [{ lesson, steps }, api] = await Promise.all([
      playableLessonFixture({ steps: [...LESSON_STEPS] }),
      request.newContext({ baseURL }),
    ]);

    const visitor = await api.get(`/v1/library/lessons/${lesson.id}`);
    const visitorText = await visitor.text();

    expect(visitor.status()).toBe(200);
    expect(visitorText).not.toContain('"steps"');

    expect(playableLibraryLessonResponseSchema.parse(JSON.parse(visitorText))).toStrictEqual({
      lesson: {
        description: lesson.description,
        estimatedMinutes: lesson.estimatedMinutes,
        id: lesson.id,
        language: lesson.language,
        title: lesson.title,
      },
      status: "sessionRequired",
    });

    const { guestApi } = await createGuest(baseURL);

    const body = await readBody({
      response: await guestApi.get(`/v1/library/lessons/${lesson.id}`),
      schema: playableLibraryLessonResponseSchema,
    });

    expect(body.status === "ready" && body.lesson.steps.map((step) => step.kind)).toStrictEqual([
      ...LESSON_STEPS,
    ]);

    await guestApi.dispose();

    const writes = await Promise.all([
      api.post(`/v1/library/lessons/${lesson.id}/starts`, { data: {} }),
      api.post(`/v1/library/lessons/${lesson.id}/completions`, { data: { runId: randomUUID() } }),
      check({
        answer: { kind: "check", optionId: "likely" },
        api,
        runId: randomUUID(),
        step: stepId(steps, "check"),
      }),
      api.post(`/v1/steps/${stepId(steps, "typedAnswer")}/answer-explanations`, {
        data: { answer: "No idea" },
      }),
    ]);

    expect(writes.map((response) => response.status())).toStrictEqual([401, 401, 401, 401]);

    await api.dispose();
  });

  test("offers a Quick test after two easy windows and remembers dismissal across retries", async () => {
    const [{ api, userId }, { lesson, steps }] = await Promise.all([
      createBearerLearner({ baseURL, prefix: "easy-windows" }),
      playableLessonFixture({ steps: ["check", "summary"] }),
    ]);

    const goal = await goalFixture({
      livingPlanWindow: {
        closed: { at: "2026-11-19T00:00:00.000Z", missedSkillIds: [], result: "easy", streak: 1 },
        correct: 19,
        missedSkillIds: [],
        total: 19,
      },
      userId,
    });

    await planFixture({ goalId: goal.id, items: [{ kind: "lesson", lessonId: lesson.id }] });
    const runId = await startRun({ api, lessonId: lesson.id });

    const checked = await check({
      answer: { kind: "check", optionId: "likely" },
      api,
      runId,
      step: stepId(steps, "check"),
    });

    expect(checked.ok()).toBe(true);

    const complete = (data: { dismissPlacementOffer?: true; runId: string }) =>
      api.post(`/v1/library/lessons/${lesson.id}/completions`, { data });

    const read = async (data: { dismissPlacementOffer?: true; runId: string }) =>
      readBody({ response: await complete(data), schema: libraryLessonCompletionSchema });

    const expected = { goalId: goal.id, kind: "quick" };
    const first = await read({ runId });
    const repeated = await read({ runId });
    const dismissed = await read({ dismissPlacementOffer: true, runId });
    const after = await read({ runId });

    expect(first.placementOffer).toStrictEqual(expected);
    expect(repeated.placementOffer).toStrictEqual(expected);
    expect(dismissed.placementOffer).toBeUndefined();
    expect(after.placementOffer).toBeUndefined();

    await api.dispose();
  });

  [null].forEach((targetLanguage) => {
    test(`skips writing in one lesson (target: ${targetLanguage}) without an answer verdict or a permanent preference`, async () => {
      const [{ api, userId }, { lesson, steps }] = await Promise.all([
        createBearerLearner({ baseURL, prefix: "writing-skip" }),
        playableLessonFixture({
          lesson: { targetLanguage },
          steps: ["typedAnswer", "typedAnswer", "summary"],
        }),
      ]);

      const runId = await startRun({ api, lessonId: lesson.id });

      const skippedWritingStepIds = steps
        .filter((step) => step.kind === "typedAnswer")
        .map((step) => step.id);

      const response = await api.post(`/v1/library/lessons/${lesson.id}/completions`, {
        data: { runId, skippedWritingStepIds },
      });

      const completion = await readBody({ response, schema: libraryLessonCompletionSchema });

      expect(completion).toMatchObject({ correctCount: 0, incorrectCount: 0 });

      const story = await readBody({
        response: await api.get(`/v1/library/lessons/${lesson.id}/completions?runId=${runId}`),
        schema: completionStorySchema,
      });

      expect(story).toStrictEqual(completion.story);
      expect(story.beats).toMatchObject([{ kind: "done", seconds: completion.seconds }]);
      expect(await prisma.attempt.count({ where: { userId } })).toBe(0);
      expect(await prisma.mistake.count({ where: { userId } })).toBe(0);

      expect(await prisma.learningEvent.findUniqueOrThrow({ where: { id: runId } })).toMatchObject({
        contentIds: { lessonId: lesson.id, skippedWritingStepIds },
        endedAt: expect.any(Date),
      });

      const repeated = await api.post(`/v1/library/lessons/${lesson.id}/completions`, {
        data: { runId },
      });

      expect(
        await readBody({ response: repeated, schema: libraryLessonCompletionSchema }),
      ).toStrictEqual(completion);

      const nextRun = await startRun({ api, lessonId: lesson.id });

      const incomplete = await api.post(`/v1/library/lessons/${lesson.id}/completions`, {
        data: { runId: nextRun },
      });

      expect(incomplete.status()).toBe(422);

      await api.dispose();
    });
  });

  test("plays a lesson from start to finish and counts it once", async () => {
    const [{ api, userId }, { lesson, steps }] = await Promise.all([
      createBearerLearner({ baseURL, prefix: "library-lesson" }),
      playableLessonFixture({ steps: [...LESSON_STEPS] }),
    ]);

    const runId = await startRun({ api, lessonId: lesson.id });

    const wrong = await readBody({
      response: await check({
        answer: { kind: "check", optionId: "size" },
        api,
        runId,
        step: stepId(steps, "check"),
      }),
      schema: lessonStepCheckResultSchema,
    });

    expect(wrong).toMatchObject({
      correctAnswer: "Where the electron is most likely to be found",
      isCorrect: false,
      savedMistake: true,
    });

    const early = await api.post(`/v1/library/lessons/${lesson.id}/completions`, {
      data: { runId },
    });

    expect(early.status()).toBe(422);

    const typed = await readBody({
      response: await check({
        answer: { kind: "typedAnswer", text: RIGHT_TYPED },
        api,
        durationMs: OVERNIGHT_MS,
        runId,
        step: stepId(steps, "typedAnswer"),
      }),
      schema: lessonStepCheckResultSchema,
    });

    expect(typed).toMatchObject({ isCorrect: true, score: 1 });

    const resumed = await readBody({
      response: await api.post(`/v1/library/lessons/${lesson.id}/starts`, {
        data: { timeZone: "America/Sao_Paulo" },
      }),
      schema: libraryLessonRunSchema,
      status: 201,
    });

    expect(resumed).toMatchObject({
      answers: [
        { isCorrect: false, stepId: stepId(steps, "check") },
        { isCorrect: true, stepId: stepId(steps, "typedAnswer") },
      ],
      replay: false,
      runId,
    });

    const [first, again] = await Promise.all([
      api.post(`/v1/library/lessons/${lesson.id}/completions`, { data: { runId } }),
      api.post(`/v1/library/lessons/${lesson.id}/completions`, { data: { runId } }),
    ]);

    const completion = await readBody({ response: first, schema: libraryLessonCompletionSchema });

    expect(completion).toMatchObject({
      correctCount: 1,
      incorrectCount: 1,
      isFirstCompletion: true,
    });

    await expect(again.json()).resolves.toStrictEqual(completion);

    const late = await check({
      answer: { kind: "check", optionId: "likely" },
      api,
      runId,
      step: stepId(steps, "check"),
    });

    expect(late.status()).toBe(409);
    await expect(late.json()).resolves.toMatchObject({ error: { code: "LESSON_RUN_ENDED" } });

    const replay = await readBody({
      response: await api.post(`/v1/library/lessons/${lesson.id}/starts`, {
        data: { timeZone: "America/Sao_Paulo" },
      }),
      schema: libraryLessonRunSchema,
      status: 201,
    });

    expect(replay).toMatchObject({ answers: [], replay: true });

    const day = await prisma.dailyProgress.findFirstOrThrow({ where: { userId } });

    expect(day.lessonsCompleted).toBe(1);

    await api.dispose();
  });

  test("refuses answers that don't fit the screen and runs of other learners", async () => {
    const [{ api }, other, { lesson, steps }] = await Promise.all([
      createBearerLearner({ baseURL, prefix: "library-invalid" }),
      createBearerLearner({ baseURL, prefix: "library-other" }),
      playableLessonFixture({ steps: [...LESSON_STEPS] }),
    ]);

    const runId = await startRun({ api, lessonId: lesson.id });

    const [hook, malformed, otherRun] = await Promise.all([
      check({ answer: { kind: "check", optionId: "no" }, api, runId, step: stepId(steps, "hook") }),
      api.post(`/v1/steps/${stepId(steps, "check")}/checks`, { data: { answer: {}, runId } }),
      check({
        answer: { kind: "check", optionId: "likely" },
        api: other.api,
        runId,
        step: stepId(steps, "check"),
      }),
    ]);

    expect([hook.status(), malformed.status(), otherRun.status()]).toStrictEqual([422, 400, 404]);

    await Promise.all([api.dispose(), other.api.dispose()]);
  });

  test("asks a guest to sign up after their three lessons", async () => {
    const [{ guestApi, userId }, { lesson }] = await Promise.all([
      createGuest(baseURL),
      playableLessonFixture({ steps: [...LESSON_STEPS] }),
    ]);

    await usageRecordsFixture({ count: 3, kind: "lessonStart", userId });

    const response = await guestApi.post(`/v1/library/lessons/${lesson.id}/starts`, { data: {} });

    expect(response.status()).toBe(403);

    await expect(response.json()).resolves.toMatchObject({
      error: {
        code: "USAGE_LIMIT_REACHED",
        details: { limit: { resource: "lessonStart", tier: "guest" } },
      },
    });

    await guestApi.dispose();
  });

  test("plays a session block inside its session, continuing its Hyperdrive", async () => {
    const [{ api, userId }, { lesson, steps }] = await Promise.all([
      createBearerLearner({ baseURL, prefix: "library-session" }),
      playableLessonFixture({ steps: [...LESSON_STEPS] }),
    ]);

    const session = await studySessionFixture({ userId });
    await studySessionBlockFixture({ lessonId: lesson.id, sessionId: session.id });

    const run = await readBody({
      response: await api.post(`/v1/library/lessons/${lesson.id}/starts`, {
        data: { studySessionId: session.id, timeZone: "America/Sao_Paulo" },
      }),
      schema: libraryLessonRunSchema,
      status: 201,
    });

    expect(run.hyperdrive).toStrictEqual({ knownStepIds: [], streak: 0 });

    const checked = await check({
      answer: { kind: "check", optionId: "likely" },
      api,
      runId: run.runId,
      step: stepId(steps, "check"),
    });

    expect(checked.status()).toBe(200);

    await expect(
      prisma.attempt.findFirstOrThrow({ where: { stepId: stepId(steps, "check"), userId } }),
    ).resolves.toMatchObject({ studySessionId: session.id });

    await api.dispose();
  });

  test("asks a guest to sign up when they ask the tutor about a Library lesson, saving nothing", async () => {
    const [{ guestApi, userId }, { lesson }] = await Promise.all([
      createGuest(baseURL),
      playableLessonFixture({ steps: [...LESSON_STEPS] }),
    ]);

    const asked = await guestApi.post(`/v1/lessons/${lesson.id}/questions`, {
      data: { context: { kind: "lesson" }, question: "Why?", requestId: randomUUID() },
    });

    expect(asked.status()).toBe(403);

    await expect(asked.json()).resolves.toMatchObject({
      error: {
        code: "USAGE_LIMIT_REACHED",
        details: { limit: { resource: "tutorMessage", tier: "guest" } },
      },
    });

    await expect(prisma.lessonQuestionThread.count({ where: { userId } })).resolves.toBe(0);

    await guestApi.dispose();
  });
});
