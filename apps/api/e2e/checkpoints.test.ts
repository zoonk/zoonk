import { randomUUID } from "node:crypto";
import { request } from "@playwright/test";
import { languageConversationViewSchema } from "@zoonk/core/language/conversations/conversation-contract";
import { studyBlockCompletionSchema } from "@zoonk/core/sessions/completion-contract";
import { closeDatabase, db, eq, foundRow, tables } from "@zoonk/db";
import { expect, test } from "@zoonk/e2e/fixtures";
import { goalFixture, planFixture } from "@zoonk/testing/fixtures/goals";
import {
  languageGoalFixture,
  reachLanguageCheckpointFixture,
} from "@zoonk/testing/fixtures/language";
import { lessonSkillFixture, libraryLessonFixture } from "@zoonk/testing/fixtures/library-lessons";
import { choiceItemContent, itemFixture, skillFixture } from "@zoonk/testing/fixtures/skills";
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
import { readBody } from "./helpers/response";

const QUESTIONS_PER_SKILL = 3;
const SKILL_NAMES = ["Discounts", "Ratios"];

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
    goalFixture({ timezone: "UTC", userId }),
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
          const firstStage = position < SKILL_NAMES.length;
          const done = position < SKILL_NAMES.length - lessonsLeft;

          return {
            lessonId: lesson.id,
            position: firstStage ? position : position + 1,
            skillId: lessonSkills[position]?.id ?? null,
            stage: firstStage ? 1 : 2,
            status: done ? ("done" as const) : ("todo" as const),
            titleSnapshot: lesson.title,
          };
        }),
        { kind: "boss" as const, position: SKILL_NAMES.length, stage: 1, titleSnapshot: "" },
      ],
    }),
  ]);

  return goal;
}

async function createLanguageBoss(userId: string) {
  const [fixture] = await Promise.all([
    languageGoalFixture({ userId }),
    db
      .insert(tables.subscriptions)
      .values({ id: randomUUID(), plan: "plus", referenceId: userId, status: "active" })
      .returning()
      .then(foundRow),
  ]);

  const { checkpoint } = await reachLanguageCheckpointFixture(fixture);
  return { boss: checkpoint, goal: fixture.goal };
}

test.describe("Checkpoints API", () => {
  const baseURL = process.env.E2E_BASE_URL ?? "";

  test.afterAll(async () => {
    await closeDatabase();
  });

  test("requires authentication", async () => {
    const api = await request.newContext({ baseURL });
    const id = randomUUID();

    const responses = await Promise.all([
      api.get(`/v1/checkpoints/${id}`),
      api.get(`/v1/challenges/${id}?timeZone=UTC`),
      api.post(`/v1/challenges/${id}/starts`, { data: { timeZone: "UTC" } }),
      api.post(`/v1/challenges/${id}/generations`),
    ]);

    expect(responses.map((response) => response.status())).toStrictEqual(responses.map(() => 401));

    await api.dispose();
  });

  test("starts a path challenge and replays a lost fight on the same day", async () => {
    const [{ api, userId }, other] = await Promise.all([
      createBearerLearner({ baseURL, prefix: "challenge" }),
      createBearerLearner({ baseURL, prefix: "challenge-other" }),
    ]);

    const goal = await createGoalAtBoss(userId, { questionsPerSkill: 4 });

    const boss = foundRow(
      await db.query.planItems.findFirst({
        where: { kind: "boss", plan: { goalId: goal.id }, stage: 1 },
      }),
    );

    const path = `/v1/challenges/${boss.id}`;

    const intro = await readBody({
      response: await api.get(`${path}?timeZone=UTC`),
      schema: challengeResponseSchema,
    });

    expect(intro).toMatchObject({
      blockId: null,
      call: null,
      goalId: goal.id,
      kind: "boss",
      passMark: 5,
      planItemId: boss.id,
      questions: 7,
      stage: 1,
      status: "ready",
    });

    await expect(
      db.$count(tables.studySessions, eq(tables.studySessions.goalId, goal.id)),
    ).resolves.toBe(0);

    const started = await readBody({
      response: await api.post(`${path}/starts`, { data: { timeZone: "UTC" } }),
      schema: challengeStartResponseSchema,
    });

    expect(started).toMatchObject({ blockId: expect.any(String) });

    const running = await readBody({
      response: await api.get(`${path}?timeZone=UTC`),
      schema: challengeResponseSchema,
    });

    // A started fight opens on the Trickster's intro, which offers Start until its first answer.
    expect(running).toMatchObject({ blockId: started.blockId, questions: 7, status: "ready" });

    const hidden = await other.api.get(`${path}?timeZone=UTC`);

    expect(hidden.status()).toBe(404);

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

    const finished = await readBody({
      response: await api.post(`${block}/completions`, { data: {} }),
      schema: studyBlockCompletionSchema,
    });

    const lost = await readBody({
      response: await api.get(`/v1/checkpoints/${started.blockId}`),
      schema: checkpointResponseSchema,
    });

    expect(finished.checkpoint?.answers[0]).toMatchObject({
      givenAnswer: tapOption(checkpoint.questions[0]?.options ?? [], { right: false }),
    });

    expect(lost.result).toMatchObject({ answers: finished.checkpoint?.answers, passed: false });
    expect(lost.retry).toBe("open");

    const replay = await readBody({
      response: await api.post(`${path}/starts`, { data: { timeZone: "UTC" } }),
      schema: challengeStartResponseSchema,
    });

    expect(replay.sessionId).toBe(started.sessionId);
    expect(replay.blockId).not.toBe(started.blockId);

    await Promise.all([api.dispose(), other.api.dispose()]);
  });

  test("a boss short of questions asks for them to be written before it starts", async () => {
    const [{ api, userId }, other] = await Promise.all([
      createBearerLearner({ baseURL, prefix: "challenge-thin" }),
      createBearerLearner({ baseURL, prefix: "challenge-thin-other" }),
    ]);

    const goal = await createGoalAtBoss(userId, { questionsPerSkill: 1 });

    // Once the path is saved, the lesson after the fight gets a stage and a fight of its own.
    const boss = foundRow(
      await db.query.planItems.findFirst({
        where: { kind: "boss", plan: { goalId: goal.id }, stage: 1 },
      }),
    );

    const path = `/v1/challenges/${boss.id}`;

    const intro = await readBody({
      response: await api.get(`${path}?timeZone=UTC`),
      schema: challengeResponseSchema,
    });

    expect(intro).toMatchObject({ status: "ready" });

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

    const skills = await db.query.lessonSkills.findMany({
      where: { lesson: { planItems: { plan: { goalId: goal.id } } } },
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

    expect(started).toMatchObject({ blockId: expect.any(String) });

    await expect(
      db.query.studySessionBlocks.findFirst({ where: { id: started.blockId } }).then(foundRow),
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

      return plan.stages
        .flatMap((stage) => stage.end ?? [])
        .find((end) => end.planItemId === boss.id);
    };

    const intro = await readBody({
      response: await api.get(`${path}?timeZone=UTC`),
      schema: challengeResponseSchema,
    });

    expect(intro).toMatchObject({ blockId: null, locked: false, questions: 0, status: "ready" });
    expect(intro.call).toMatchObject({ level: "A2", targetLanguage: "en" });

    await expect(readPlanCheckpoint()).resolves.toMatchObject({
      kind: "call",
      planItemId: boss.id,
      state: "todo",
    });

    await db
      .update(tables.subscriptions)
      .set({ status: "canceled" })
      .where(eq(tables.subscriptions.referenceId, userId));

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

    await expect(
      db.$count(tables.studySessions, eq(tables.studySessions.userId, userId)),
    ).resolves.toBe(0);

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
      kind: "practice",
      planItemId: boss.id,
      state: "todo",
    });

    await expect(
      db.$count(tables.languageConversations, eq(tables.languageConversations.userId, userId)),
    ).resolves.toBe(0);

    await expect(db.$count(tables.aiCalls, eq(tables.aiCalls.userId, userId))).resolves.toBe(0);

    await expect(
      db.$count(tables.usageRecords, eq(tables.usageRecords.userId, userId)),
    ).resolves.toBe(0);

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

    expect(before).toMatchObject({ kind: "practice", locked: false });

    await db
      .update(tables.subscriptions)
      .set({ status: "canceled" })
      .where(eq(tables.subscriptions.referenceId, userId));

    const after = await readBody({
      response: await api.get(`/v1/language-conversations/${call.conversationId}`),
      schema: languageConversationViewSchema,
    });

    expect(after).toMatchObject({ kind: "practice", locked: true });

    const [refused, callStart] = await Promise.all([
      api.post(`/v1/language-conversations/${call.conversationId}/calls`),
      api.post("/v1/language-conversations", {
        data: { blockId: started.blockId, kind: "checkpoint" },
      }),
    ]);

    expect(refused.status()).toBe(402);
    await expect(refused.json()).resolves.toMatchObject({ error: { code: "PLUS_REQUIRED" } });

    await expect(
      readBody({ response: callStart, schema: languageConversationCreatedSchema, status: 201 }),
    ).resolves.toMatchObject({ conversationId: call.conversationId });

    await db
      .update(tables.languageConversations)
      .set({ spokenSeconds: 0, status: "completed" })
      .where(eq(tables.languageConversations.id, call.conversationId));

    const completed = await readBody({
      response: await api.get(`/v1/language-conversations/${call.conversationId}`),
      schema: languageConversationViewSchema,
    });

    expect(completed).toMatchObject({ locked: false, status: "completed" });

    await db
      .update(tables.planItems)
      .set({ status: "done" })
      .where(eq(tables.planItems.id, boss.id));

    const done = await readBody({
      response: await api.get(`/v1/challenges/${boss.id}?timeZone=UTC`),
      schema: challengeResponseSchema,
    });

    expect(done).toMatchObject({ locked: false, status: "done" });

    await expect(db.$count(tables.aiCalls, eq(tables.aiCalls.userId, userId))).resolves.toBe(0);

    await expect(
      db.$count(tables.usageRecords, eq(tables.usageRecords.userId, userId)),
    ).resolves.toBe(0);

    await api.dispose();
  });
});
