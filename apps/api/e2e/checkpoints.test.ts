import { randomUUID } from "node:crypto";
import { request } from "@playwright/test";
import { CHECKPOINT_QUESTIONS } from "@zoonk/core/checkpoints/checkpoint-rules";
import { languageConversationViewSchema } from "@zoonk/core/language/conversations/conversation-contract";
import { studyBlockCompletionSchema } from "@zoonk/core/sessions/completion-contract";
import { prisma } from "@zoonk/db";
import { expect, test } from "@zoonk/e2e/fixtures";
import { goalFixture, planFixture } from "@zoonk/testing/fixtures/goals";
import {
  languageGoalFixture,
  reachLanguageCheckpointFixture,
} from "@zoonk/testing/fixtures/language";
import { learningEventFixture } from "@zoonk/testing/fixtures/learning-events";
import { lessonSkillFixture, libraryLessonFixture } from "@zoonk/testing/fixtures/library-lessons";
import { choiceItemContent, itemFixture, skillFixture } from "@zoonk/testing/fixtures/skills";
import { getDateInTimeZone } from "@zoonk/utils/time-zone";
import {
  challengeGenerationSchema,
  challengeStartResponseSchema,
} from "../src/lib/openapi/schemas/challenge-actions";
import {
  challengeResponseSchema,
  checkpointResponseSchema,
} from "../src/lib/openapi/schemas/checkpoints";
import { languageConversationCreatedSchema } from "../src/lib/openapi/schemas/language";
import { planResponseSchema } from "../src/lib/openapi/schemas/plans";
import { createBearerLearner } from "./helpers/bearer";
import { tapOption } from "./helpers/choices";
import { openStudyDay } from "./helpers/open-study-day";
import { readBody } from "./helpers/response";

const QUESTIONS_PER_SKILL = 3;
const SKILL_NAMES = ["Discounts", "Ratios"];

const BOSS_QUESTIONS = QUESTIONS_PER_SKILL * SKILL_NAMES.length;

function addQuestions({ count, skillId }: { count: number; skillId: string }) {
  return Array.from({ length: count }, () =>
    itemFixture({ content: choiceItemContent(), skillId }),
  );
}

async function createGoalAtBoss(
  userId: string,
  {
    lessonsLeft = 0,
    questionsPerSkill = QUESTIONS_PER_SKILL,
  }: { lessonsLeft?: number; questionsPerSkill?: number } = {},
) {
  const [goal, [skills, next], lessons] = await Promise.all([
    goalFixture({ dailyMinutes: 30, timezone: "UTC", userId }),
    Promise.all([
      Promise.all(SKILL_NAMES.map((name) => skillFixture({ name }))),
      skillFixture({ name: "Percent change" }),
    ]),
    Promise.all([
      libraryLessonFixture({ title: "Discounts" }),
      libraryLessonFixture({ title: "Ratios" }),
      libraryLessonFixture({ title: "Percent change" }),
    ]),
  ]);

  const lessonSkills = [...skills, next];

  await Promise.all([
    ...skills.flatMap((skill) => addQuestions({ count: questionsPerSkill, skillId: skill.id })),
    ...lessonSkills.map((skill, index) =>
      lessonSkillFixture({ lessonId: lessons[index]?.id ?? "", skillId: skill.id }),
    ),
    planFixture({
      goalId: goal.id,
      items: [
        ...lessons.map((lesson, position) => {
          const firstPhase = position < SKILL_NAMES.length;
          const done = position < SKILL_NAMES.length - lessonsLeft;

          return {
            lessonId: lesson.id,
            phase: firstPhase ? 0 : 1,
            position: firstPhase ? position : position + 1,
            skillId: lessonSkills[position]?.id ?? null,
            status: done ? ("done" as const) : ("todo" as const),
            titleSnapshot: lesson.title,
          };
        }),
        {
          kind: "boss" as const,
          position: SKILL_NAMES.length,
          scheduledFor: getDateInTimeZone({ date: new Date(), timeZone: "UTC" }),
          titleSnapshot: "Boss",
        },
      ],
      phases: [{ name: "Basics" }, { name: "Mix" }],
    }),
  ]);

  return goal;
}

async function createLanguageBoss(userId: string) {
  const [fixture] = await Promise.all([
    languageGoalFixture({ userId }),
    prisma.subscription.create({
      data: { id: randomUUID(), plan: "plus", referenceId: userId, status: "active" },
    }),
  ]);

  const { checkpoint } = await reachLanguageCheckpointFixture(fixture);
  return { boss: checkpoint, goal: fixture.goal };
}

test.describe("Checkpoints API", () => {
  const baseURL = process.env.E2E_BASE_URL ?? "";

  test.afterAll(async () => {
    await prisma.$disconnect();
  });

  test("requires authentication", async () => {
    const api = await request.newContext({ baseURL });
    const id = randomUUID();

    const responses = await Promise.all([
      api.get(`/v1/checkpoints/${id}`),
      api.post(`/v1/checkpoints/${id}/moves`, { data: {} }),
      api.delete(`/v1/checkpoints/${id}/moves/${randomUUID()}`),
      api.get(`/v1/challenges/${id}?timeZone=UTC`),
      api.post(`/v1/challenges/${id}/starts`, { data: { timeZone: "UTC" } }),
      api.post(`/v1/challenges/${id}/moves`, { data: { timeZone: "UTC" } }),
      api.delete(`/v1/challenges/${id}/moves/${randomUUID()}?timeZone=UTC`),
      api.get(`/v1/challenges/${id}/schedule?timeZone=UTC`),
      api.post(`/v1/challenges/${id}/schedule`, { data: { date: null, timeZone: "UTC" } }),
      api.delete(`/v1/challenges/${id}/schedule/${randomUUID()}?timeZone=UTC`),
      api.post(`/v1/challenges/${id}/generations`),
    ]);

    expect(responses.map((response) => response.status())).toStrictEqual(responses.map(() => 401));

    await api.dispose();
  });

  test("describes a boss upfront, then how the duel went, only to its learner", async () => {
    const [{ api, userId }, other] = await Promise.all([
      createBearerLearner({ baseURL, prefix: "checkpoint" }),
      createBearerLearner({ baseURL, prefix: "checkpoint-other" }),
    ]);

    const goal = await createGoalAtBoss(userId);

    const today = await openStudyDay({ api, goalId: goal.id });

    const boss = today.blocks.find((block) => block.kind === "checkpoint");
    const path = `/v1/checkpoints/${boss?.id}`;

    const before = await readBody({
      response: await api.get(path),
      schema: checkpointResponseSchema,
    });

    expect(before).toMatchObject({
      kind: "boss",
      reward: { brainPower: 500 },
      sessionId: today.id,
      status: "pending",
    });

    expect(before.questions).toHaveLength(BOSS_QUESTIONS);

    const blockPath = `/v1/study-sessions/${today.id}/blocks/${boss?.id}`;
    await api.post(`${blockPath}/starts`, { data: {} });

    await before.questions.reduce(async (previous, question) => {
      await previous;

      await api.post(`${blockPath}/answers`, {
        data: { answer: tapOption(question.options), durationMs: 4000, itemId: question.itemId },
      });
    }, Promise.resolve());

    const completed = await readBody({
      response: await api.post(`${blockPath}/completions`, { data: {} }),
      schema: studyBlockCompletionSchema,
    });

    const after = await readBody({
      response: await api.get(path),
      schema: checkpointResponseSchema,
    });

    expect(after).toMatchObject({
      result: { correct: BOSS_QUESTIONS, passed: true, total: BOSS_QUESTIONS },
      reward: { brainPower: completed.brainPower },
      status: "completed",
    });

    const hidden = await other.api.get(path);

    expect(hidden.status()).toBe(404);

    const bossMove = await api.post(`${path}/moves`, { data: {} });

    expect(bossMove.status()).toBe(404);
  });

  test("starts a path challenge and replays a lost fight on the same day", async () => {
    const [{ api, userId }, other] = await Promise.all([
      createBearerLearner({ baseURL, prefix: "challenge" }),
      createBearerLearner({ baseURL, prefix: "challenge-other" }),
    ]);

    const goal = await createGoalAtBoss(userId, {
      questionsPerSkill: CHECKPOINT_QUESTIONS / SKILL_NAMES.length,
    });

    await prisma.plan.update({
      data: { inputsKey: "path:checkpoint" },
      where: { goalId: goal.id },
    });

    const boss = await prisma.planItem.findFirstOrThrow({
      where: { kind: "boss", phase: 0, plan: { goalId: goal.id } },
    });

    const path = `/v1/challenges/${boss.id}`;

    const intro = await readBody({
      response: await api.get(`${path}?timeZone=UTC`),
      schema: challengeResponseSchema,
    });

    expect(intro).toMatchObject({
      blockId: null,
      call: null,
      date: null,
      goalId: goal.id,
      kind: "boss",
      planItemId: boss.id,
      questions: null,
      status: "ready",
      waitReason: null,
    });

    await expect(prisma.studySession.count({ where: { goalId: goal.id } })).resolves.toBe(0);

    const started = await readBody({
      response: await api.post(`${path}/starts`, { data: { timeZone: "UTC" } }),
      schema: challengeStartResponseSchema,
    });

    expect(started).toMatchObject({ blockId: expect.any(String), kind: "checkpoint" });

    const running = await readBody({
      response: await api.get(`${path}?timeZone=UTC`),
      schema: challengeResponseSchema,
    });

    expect(running).toMatchObject({
      blockId: started.blockId,
      questions: CHECKPOINT_QUESTIONS,
      status: "started",
      waitReason: null,
    });

    const [hidden, bossMove] = await Promise.all([
      other.api.get(`${path}?timeZone=UTC`),
      api.post(`${path}/moves`, { data: { timeZone: "UTC" } }),
    ]);

    expect(hidden.status()).toBe(404);

    expect(bossMove.status()).toBe(409);

    const checkpoint = await readBody({
      response: await api.get(`/v1/checkpoints/${started.blockId}`),
      schema: checkpointResponseSchema,
    });

    const block = `/v1/study-sessions/${started.sessionId}/blocks/${started.blockId}`;

    await checkpoint.questions.reduce(async (previous, question) => {
      await previous;

      await api.post(`${block}/answers`, {
        data: {
          answer: tapOption(question.options, { right: false }),
          durationMs: 4000,
          itemId: question.itemId,
        },
      });
    }, Promise.resolve());

    await readBody({
      response: await api.post(`${block}/completions`, { data: {} }),
      schema: studyBlockCompletionSchema,
    });

    const lost = await readBody({
      response: await api.get(`/v1/checkpoints/${started.blockId}`),
      schema: checkpointResponseSchema,
    });

    expect(lost.result).toMatchObject({ passed: false });
    expect(lost.retry).toBe("open");

    const replay = await readBody({
      response: await api.post(`${path}/starts`, { data: { timeZone: "UTC" } }),
      schema: challengeStartResponseSchema,
    });

    expect(replay.sessionId).toBe(started.sessionId);
    expect(replay.blockId).not.toBe(started.blockId);

    await Promise.all([api.dispose(), other.api.dispose()]);
  });

  test("a boss after today's unfinished lesson says it waits, as Start refuses, until that lesson is completed", async () => {
    const { api, userId } = await createBearerLearner({ baseURL, prefix: "challenge-wait" });
    const goal = await createGoalAtBoss(userId, { lessonsLeft: 1 });

    const boss = await prisma.planItem.findFirstOrThrow({
      where: { kind: "boss", phase: 0, plan: { goalId: goal.id } },
    });

    const path = `/v1/challenges/${boss.id}`;

    const readIntro = async () =>
      readBody({
        response: await api.get(`${path}?timeZone=UTC`),
        schema: challengeResponseSchema,
      });

    await expect(readIntro()).resolves.toMatchObject({ status: "ready", waitReason: "lessons" });

    const today = await openStudyDay({ api, goalId: goal.id });
    const checkpoint = today.blocks.find((block) => block.kind === "checkpoint");

    const lesson = today.blocks.find(
      (block) => block.kind === "learn" && block.position < (checkpoint?.position ?? 0),
    );

    if (!checkpoint || !lesson) {
      throw new Error("Expected the phase's last lesson, then its boss, in the opened day");
    }

    await expect(readIntro()).resolves.toMatchObject({
      blockId: checkpoint.id,
      status: "ready",
      waitReason: "lessons",
    });

    const refused = await api.post(`${path}/starts`, { data: { timeZone: "UTC" } });

    expect(refused.status()).toBe(409);

    await expect(refused.json()).resolves.toMatchObject({
      error: { code: "EARLIER_FIRST", details: { reason: "lessons" } },
    });

    const lessonPath = `/v1/study-sessions/${today.id}/blocks/${lesson.id}`;
    await api.post(`${lessonPath}/starts`, { data: {} });

    await learningEventFixture({
      contentIds: { lessonId: lesson.lessonId ?? "", studySessionId: today.id },
      userId,
    });

    await readBody({
      response: await api.post(`${lessonPath}/completions`, { data: {} }),
      schema: studyBlockCompletionSchema,
    });

    await expect(readIntro()).resolves.toMatchObject({ status: "ready", waitReason: null });

    await expect(
      readBody({
        response: await api.post(`${path}/starts`, { data: { timeZone: "UTC" } }),
        schema: challengeStartResponseSchema,
      }),
    ).resolves.toMatchObject({ blockId: checkpoint.id, kind: "checkpoint" });

    await api.dispose();
  });

  test("a boss short of questions asks for them to be written before it starts", async () => {
    const [{ api, userId }, other] = await Promise.all([
      createBearerLearner({ baseURL, prefix: "challenge-thin" }),
      createBearerLearner({ baseURL, prefix: "challenge-thin-other" }),
    ]);

    const goal = await createGoalAtBoss(userId, { questionsPerSkill: 1 });

    const boss = await prisma.planItem.findFirstOrThrow({
      where: { kind: "boss", phase: 0, plan: { goalId: goal.id } },
    });

    const path = `/v1/challenges/${boss.id}`;

    const intro = await readBody({
      response: await api.get(`${path}?timeZone=UTC`),
      schema: challengeResponseSchema,
    });

    expect(intro).toMatchObject({ passMark: 7, questions: 10, status: "ready" });

    const refused = await api.post(`${path}/starts`, { data: { timeZone: "UTC" } });

    expect(refused.status()).toBe(409);
    await expect(refused.json()).resolves.toMatchObject({ error: { code: "QUESTIONS_NEEDED" } });

    const [hidden, writing] = await Promise.all([
      other.api.post(`${path}/generations`),
      api.post(`${path}/generations`),
    ]);

    expect(hidden.status()).toBe(404);

    const run = await readBody({
      response: writing,
      schema: challengeGenerationSchema,
      status: 202,
    });

    expect(run).toStrictEqual({ generationId: expect.any(String), status: "generating" });
    expect(writing.headers().location).toBe(`/v1/generations/${run.generationId}`);

    const skills = await prisma.lessonSkill.findMany({
      where: { lesson: { planItems: { some: { phase: 0, plan: { goalId: goal.id } } } } },
    });

    await Promise.all(
      skills.flatMap((skill) => addQuestions({ count: 4, skillId: skill.skillId })),
    );

    await expect(
      readBody({
        response: await api.post(`${path}/generations`),
        schema: challengeGenerationSchema,
      }),
    ).resolves.toStrictEqual({ generationId: null, status: "ready" });

    const started = await readBody({
      response: await api.post(`${path}/starts`, { data: { timeZone: "UTC" } }),
      schema: challengeStartResponseSchema,
    });

    expect(started).toMatchObject({ blockId: expect.any(String), kind: "checkpoint" });

    await expect(
      prisma.studySessionBlock.findUniqueOrThrow({ where: { id: started.blockId } }),
    ).resolves.toMatchObject({ status: "active" });
  });

  test("a language challenge locks when Plus lapses between its intro and Start", async () => {
    const { api, userId } = await createBearerLearner({ baseURL, prefix: "language-lapse" });
    const { boss, goal } = await createLanguageBoss(userId);
    const path = `/v1/challenges/${boss.id}`;

    const readPlanCheckpoint = async () => {
      const plan = await readBody({
        response: await api.get(`/v1/goals/${goal.id}/plan`),
        schema: planResponseSchema,
      });

      return plan.phases.find((phase) => phase.index === 1)?.checkpoint;
    };

    const intro = await readBody({
      response: await api.get(`${path}?timeZone=UTC`),
      schema: challengeResponseSchema,
    });

    expect(intro).toMatchObject({ blockId: null, locked: false, questions: 0, status: "ready" });
    expect(intro.call).toMatchObject({ level: "A2", targetLanguage: "en" });

    await expect(readPlanCheckpoint()).resolves.toMatchObject({
      locked: false,
      planItemId: boss.id,
      state: "upcoming",
    });

    await prisma.subscription.updateMany({
      data: { status: "canceled" },
      where: { referenceId: userId },
    });

    const [refused, generation] = await Promise.all([
      api.post(`${path}/starts`, { data: { timeZone: "UTC" } }),
      api.post(`${path}/generations`),
    ]);

    await Promise.all(
      [refused, generation].map(async (response) => {
        expect(response.status()).toBe(402);
        await expect(response.json()).resolves.toMatchObject({ error: { code: "PLUS_REQUIRED" } });
      }),
    );

    await expect(prisma.studySession.count({ where: { userId } })).resolves.toBe(0);

    const locked = await readBody({
      response: await api.get(`${path}?timeZone=UTC`),
      schema: challengeResponseSchema,
    });

    expect(locked).toMatchObject({
      locked: true,
      questions: 0,
      result: null,
      status: "plusRequired",
    });

    expect(locked.call).toStrictEqual(intro.call);

    await expect(readPlanCheckpoint()).resolves.toMatchObject({
      locked: true,
      planItemId: boss.id,
    });

    await expect(prisma.languageConversation.count({ where: { userId } })).resolves.toBe(0);
    await expect(prisma.aiCall.count({ where: { userId } })).resolves.toBe(0);
    await expect(prisma.usageRecord.count({ where: { userId } })).resolves.toBe(0);

    await api.dispose();
  });

  test("a checkpoint call opened with Plus stays open but cannot connect after the subscription lapses", async () => {
    const { api, userId } = await createBearerLearner({
      baseURL,
      prefix: "language-connect-lapse",
    });

    const { boss } = await createLanguageBoss(userId);

    const started = await readBody({
      response: await api.post(`/v1/challenges/${boss.id}/starts`, { data: { timeZone: "UTC" } }),
      schema: challengeStartResponseSchema,
    });

    const call = await readBody({
      response: await api.post("/v1/language-conversations", {
        data: { blockId: started.blockId, kind: "checkpoint" },
      }),
      schema: languageConversationCreatedSchema,
      status: 201,
    });

    const before = await readBody({
      response: await api.get(`/v1/language-conversations/${call.conversationId}`),
      schema: languageConversationViewSchema,
    });

    expect(before).toMatchObject({ kind: "checkpoint", locked: false });

    await prisma.subscription.updateMany({
      data: { status: "canceled" },
      where: { referenceId: userId },
    });

    const after = await readBody({
      response: await api.get(`/v1/language-conversations/${call.conversationId}`),
      schema: languageConversationViewSchema,
    });

    expect(after).toMatchObject({ kind: "checkpoint", locked: true });

    const [refused, blockStart, callStart] = await Promise.all([
      api.post(`/v1/language-conversations/${call.conversationId}/connections`),
      api.post(`/v1/study-sessions/${started.sessionId}/blocks/${started.blockId}/starts`, {
        data: { timeZone: "UTC" },
      }),
      api.post("/v1/language-conversations", {
        data: { blockId: started.blockId, kind: "checkpoint" },
      }),
    ]);

    expect(refused.status()).toBe(402);
    await expect(refused.json()).resolves.toMatchObject({ error: { code: "PLUS_REQUIRED" } });
    expect(blockStart.status()).toBe(200);

    await expect(
      readBody({ response: callStart, schema: languageConversationCreatedSchema, status: 201 }),
    ).resolves.toMatchObject({ conversationId: call.conversationId });

    await prisma.languageConversation.update({
      data: { spokenSeconds: 0, status: "completed" },
      where: { id: call.conversationId },
    });

    const completed = await readBody({
      response: await api.get(`/v1/language-conversations/${call.conversationId}`),
      schema: languageConversationViewSchema,
    });

    expect(completed).toMatchObject({
      locked: true,
      result: { passed: false },
      status: "completed",
    });

    await prisma.planItem.update({ data: { status: "done" }, where: { id: boss.id } });

    const done = await readBody({
      response: await api.get(`/v1/challenges/${boss.id}?timeZone=UTC`),
      schema: challengeResponseSchema,
    });

    expect(done).toMatchObject({ locked: false, status: "done" });

    await expect(prisma.aiCall.count({ where: { userId } })).resolves.toBe(0);
    await expect(prisma.usageRecord.count({ where: { userId } })).resolves.toBe(0);

    await api.dispose();
  });
});
