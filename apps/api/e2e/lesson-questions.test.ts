import { randomUUID } from "node:crypto";
import { type APIRequestContext, request } from "@playwright/test";
import {
  createdLessonQuestionSchema,
  lessonQuestionThreadResponseSchema,
} from "@zoonk/core/lesson-questions/contract";
import { countRows, found, prisma } from "@zoonk/db";
import { expect, test } from "@zoonk/e2e/fixtures";
import { playableLessonFixture } from "@zoonk/testing/fixtures/playable-lessons";
import { usageRecordsFixture } from "@zoonk/testing/fixtures/usage";
import { createBearerLearner } from "./helpers/bearer";
import { readBody } from "./helpers/response";

const LESSON_STEPS = ["explanation", "check", "summary"] as const;
const FREE_DAILY_TUTOR_MESSAGES = 10;
const OVERSIZED_OPTION_ID_LENGTH = 41;
const OVERSIZED_TYPED_ANSWER_LENGTH = 1001;

function stepOf(steps: { id: string; kind: string; position: number }[], kind: string) {
  const step = steps.find((candidate) => candidate.kind === kind);

  if (!step) {
    throw new Error(`The lesson has no ${kind} step`);
  }

  return { id: step.id, stepNumber: step.position + 1 };
}

function ask({
  api,
  context = { kind: "lesson" },
  lessonId,
  question = "Why is it drawn as a cloud?",
  requestId = randomUUID(),
}: {
  api: APIRequestContext;
  context?: object;
  lessonId: string;
  question?: string;
  requestId?: string;
}) {
  return api.post(`/v1/lessons/${lessonId}/questions`, { data: { context, question, requestId } });
}

async function askQuestion(input: Parameters<typeof ask>[0]) {
  return readBody({ response: await ask(input), schema: createdLessonQuestionSchema, status: 201 });
}

function asRead({
  missionMoment,
  onboardingMissions,
  ...question
}: Awaited<ReturnType<typeof askQuestion>>) {
  expect(missionMoment).toBeNull();
  expect(onboardingMissions).toBeNull();

  return question;
}

test.describe("Lesson questions API", () => {
  let baseURL: string;

  test.beforeAll(() => {
    baseURL = process.env.E2E_BASE_URL ?? "";
  });

  test("requires a session to read, ask and answer", async () => {
    const anonymous = await request.newContext({ baseURL });
    const { lesson } = await playableLessonFixture({ steps: [...LESSON_STEPS] });

    const responses = await Promise.all([
      anonymous.get(`/v1/lessons/${lesson.id}/questions`),
      ask({ api: anonymous, lessonId: lesson.id }),
      anonymous.post(`/v1/questions/${randomUUID()}/answers`),
    ]);

    expect(responses.map((response) => response.status())).toStrictEqual([401, 401, 401]);

    await anonymous.dispose();
  });

  test("keeps a private thread, replays a request and refuses to answer a finished turn", async () => {
    const [{ api }, other, { lesson }] = await Promise.all([
      createBearerLearner({ baseURL, prefix: "lesson-question-thread" }),
      createBearerLearner({ baseURL, prefix: "lesson-question-thread-other" }),
      playableLessonFixture({ steps: [...LESSON_STEPS] }),
    ]);

    const empty = await api.get(`/v1/lessons/${lesson.id}/questions`);

    expect(empty.status()).toBe(200);
    await expect(empty.json()).resolves.toBeNull();

    const requestId = randomUUID();
    const question = `How does this connect ${randomUUID()}?`;
    const created = await askQuestion({ api, lessonId: lesson.id, question, requestId });

    expect(created).toMatchObject({ answer: null, context: { kind: "lesson" }, status: "pending" });

    const [read, replay, conflicting, hidden] = await Promise.all([
      api.get(`/v1/questions/${created.id}`),
      ask({ api, lessonId: lesson.id, question, requestId }),
      ask({ api, lessonId: lesson.id, question: `${question} differently`, requestId }),
      other.api.get(`/v1/questions/${created.id}`),
    ]);

    await expect(read.json()).resolves.toStrictEqual(asRead(created));
    expect(replay.status()).toBe(201);
    await expect(replay.json()).resolves.toStrictEqual(created);
    expect(conflicting.status()).toBe(409);
    await expect(conflicting.json()).resolves.toMatchObject({ error: { code: "CONFLICT" } });
    expect(hidden.status()).toBe(404);

    await expect(
      readBody({
        response: await api.get(`/v1/lessons/${lesson.id}/questions`),
        schema: lessonQuestionThreadResponseSchema,
      }),
    ).resolves.toMatchObject({ lessonId: lesson.id, questions: [asRead(created)] });

    await found(
      prisma.orm.public.LessonQuestion.where({ id: created.id }).updateAll({
        answer: "A durable answer",
        status: "completed",
      }),
    );

    const answer = await api.post(`/v1/questions/${created.id}/answers`);

    expect(answer.status()).toBe(409);
    await expect(answer.json()).resolves.toMatchObject({ error: { code: "CONFLICT" } });

    await Promise.all([api.dispose(), other.api.dispose()]);
  });

  test("grades an answer on the server and refuses oversized or made-up answers", async () => {
    const [{ api, userId }, { lesson, steps }] = await Promise.all([
      createBearerLearner({ baseURL, prefix: "lesson-question-answers" }),
      playableLessonFixture({ steps: [...LESSON_STEPS] }),
    ]);

    const check = stepOf(steps, "check");

    const answerContext = (answer: object) => ({
      answer,
      kind: "answer",
      stepId: check.id,
      stepNumber: check.stepNumber,
    });

    const [oversizedOption, oversizedText, madeUpOption] = await Promise.all([
      ask({
        api,
        context: answerContext({ kind: "check", optionId: "x".repeat(OVERSIZED_OPTION_ID_LENGTH) }),
        lessonId: lesson.id,
      }),
      ask({
        api,
        context: answerContext({
          kind: "typedAnswer",
          text: "x".repeat(OVERSIZED_TYPED_ANSWER_LENGTH),
        }),
        lessonId: lesson.id,
      }),
      ask({
        api,
        context: answerContext({ kind: "check", optionId: "not-an-option" }),
        lessonId: lesson.id,
      }),
    ]);

    expect([oversizedOption.status(), oversizedText.status()]).toStrictEqual([400, 400]);

    await expect(oversizedOption.json()).resolves.toMatchObject({
      error: { code: "VALIDATION_ERROR" },
    });

    expect(madeUpOption.status()).toBe(422);

    await expect(madeUpOption.json()).resolves.toMatchObject({
      error: { code: "UNPROCESSABLE_ENTITY" },
    });

    await expect(
      countRows(
        prisma.orm.public.LessonQuestionThread.where({ libraryLessonId: lesson.id, userId }),
      ),
    ).resolves.toBe(0);

    const graded = await askQuestion({
      api,
      context: answerContext({ kind: "check", optionId: "likely" }),
      lessonId: lesson.id,
      question: "Why is this right?",
    });

    expect(graded.context).toStrictEqual({
      kind: "answer",
      stepId: check.id,
      stepNumber: check.stepNumber,
    });

    await expect(
      prisma.orm.public.LessonQuestion.where({ id: graded.id }).firstOrThrow(),
    ).resolves.toMatchObject({
      contextSnapshot: {
        answer: {
          isCorrect: true,
          selectedAnswer: "Where the electron is most likely to be found",
        },
      },
    });

    await api.dispose();
  });

  test("refuses a question at the day's limit when it's asked, without saving it", async () => {
    const [{ api, userId }, { lesson }] = await Promise.all([
      createBearerLearner({ baseURL, prefix: "lesson-question-limit" }),
      playableLessonFixture({ steps: [...LESSON_STEPS] }),
    ]);

    await usageRecordsFixture({ count: FREE_DAILY_TUTOR_MESSAGES, kind: "tutorMessage", userId });

    const refused = await ask({ api, lessonId: lesson.id });

    expect(refused.status()).toBe(402);

    await expect(refused.json()).resolves.toMatchObject({
      error: { code: "USAGE_LIMIT_REACHED", details: { limit: { resource: "tutorMessage" } } },
    });

    await expect(
      countRows(
        prisma.orm.public.LessonQuestion.where((row) =>
          row.thread.some((thread) => thread.userId.eq(userId)),
        ),
      ),
    ).resolves.toBe(0);

    await api.dispose();
  });

  test("answers the earliest unfinished turn first and releases a refused one", async () => {
    const [{ api, userId }, { lesson }] = await Promise.all([
      createBearerLearner({ baseURL, prefix: "lesson-question-order" }),
      playableLessonFixture({ steps: [...LESSON_STEPS] }),
    ]);

    const first = await askQuestion({ api, lessonId: lesson.id, question: "First question" });

    await found(
      prisma.orm.public.LessonQuestion.where({ id: first.id }).updateAll({
        answer: "An answer for now",
        status: "completed",
      }),
    );

    const second = await askQuestion({ api, lessonId: lesson.id, question: "Second question" });

    await Promise.all([
      found(
        prisma.orm.public.LessonQuestion.where({ id: first.id }).updateAll({
          answer: null,
          status: "pending",
        }),
      ),
      usageRecordsFixture({ count: FREE_DAILY_TUTOR_MESSAGES, kind: "tutorMessage", userId }),
      // A question saved before questions were admitted when asked has no claim of its own yet.
      prisma.orm.public.UsageRecord.where({ targetId: first.id, userId }).deleteAndCount(),
    ]);

    const [firstAnswer, secondAnswer] = await Promise.all([
      api.post(`/v1/questions/${first.id}/answers`),
      api.post(`/v1/questions/${second.id}/answers`),
    ]);

    expect(firstAnswer.status()).toBe(402);

    await expect(firstAnswer.json()).resolves.toMatchObject({
      error: { code: "USAGE_LIMIT_REACHED", details: { limit: { resource: "tutorMessage" } } },
    });

    expect(secondAnswer.status()).toBe(409);
    await expect(secondAnswer.json()).resolves.toMatchObject({ error: { code: "CONFLICT" } });

    const [storedFirst, storedSecond] = await Promise.all([
      prisma.orm.public.LessonQuestion.where({ id: first.id }).firstOrThrow(),
      prisma.orm.public.LessonQuestion.where({ id: second.id }).firstOrThrow(),
    ]);

    expect(storedFirst).toMatchObject({ generationRevision: 1, status: "failed" });
    expect(storedSecond).toMatchObject({ generationRevision: 0, status: "pending" });

    await api.dispose();
  });
});
