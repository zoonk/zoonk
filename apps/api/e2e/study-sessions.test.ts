import { randomUUID } from "node:crypto";
import { request } from "@playwright/test";
import { MAX_ANSWER_ENTRIES, MAX_MATCH_MISSES } from "@zoonk/core/sessions/answer-limits";
import { goalNextSchema } from "@zoonk/core/stops/goal-next-contract";
import { skippedStopSchema, startedStopSchema } from "@zoonk/core/stops/stop-action-contract";
import { db, eq, foundRow, matching, tables } from "@zoonk/db";
import { expect, test } from "@zoonk/e2e/fixtures";
import {
  goalFixture,
  planFixture,
  planItemFixture,
  plannedSkills,
} from "@zoonk/testing/fixtures/goals";
import { lessonSkillFixture } from "@zoonk/testing/fixtures/library-lessons";
import { organizationFixture } from "@zoonk/testing/fixtures/orgs";
import { playableLessonFixture } from "@zoonk/testing/fixtures/playable-lessons";
import { itemFixture, skillFixture } from "@zoonk/testing/fixtures/skills";
import {
  studySessionBlockFixture,
  studySessionFixture,
} from "@zoonk/testing/fixtures/study-sessions";
import { userFixture } from "@zoonk/testing/fixtures/users";
import { wordFixture } from "@zoonk/testing/fixtures/words";
import { MS_PER_DAY } from "@zoonk/utils/date";
import {
  buddyStatusResponseSchema,
  milestoneListResponseSchema,
  milestoneWinsResponseSchema,
} from "../src/lib/openapi/schemas/milestones";
import { mistakePracticeResponseSchema } from "../src/lib/openapi/schemas/mistakes";
import { planResponseSchema } from "../src/lib/openapi/schemas/plans";
import {
  studyAnswerFeedbackResponseSchema,
  studyBlockDetailResponseSchema,
} from "../src/lib/openapi/schemas/study-sessions";
import { createBearerLearner } from "./helpers/bearer";
import { readBody } from "./helpers/response";

const baseURL = process.env.E2E_BASE_URL ?? "";

test.describe("Study sessions API", () => {
  test("requires authentication for every session resource", async () => {
    const api = await request.newContext({ baseURL });
    const id = randomUUID();

    const responses = await Promise.all([
      api.get(`/v1/study-sessions/${id}/blocks/${id}`),
      api.post(`/v1/study-sessions/${id}/blocks/${id}/completions`, { data: {} }),
      api.get("/v1/me/milestones"),
      api.post(`/v1/me/milestones/${id}/views`),
      api.get("/v1/me/weekly-recap"),
      api.get("/v1/me/buddy"),
    ]);

    expect(responses.map((response) => response.status())).toStrictEqual(responses.map(() => 401));

    await api.dispose();
  });

  test("reads the next block and opens its first stop only once", async () => {
    const { api, userId } = await createBearerLearner({ baseURL, prefix: "goal-stop" });

    const [goal, { lesson }] = await Promise.all([
      goalFixture({ timezone: "UTC", userId }),
      playableLessonFixture({ lesson: { title: "Compare two ratios" } }),
    ]);

    const plan = await planFixture({ goalId: goal.id, inputsKey: "stages:2:test" });

    await planItemFixture({ lessonId: lesson.id, planId: plan.id, titleSnapshot: lesson.title });

    const path = `/v1/goals/${goal.id}`;

    const next = await readBody({
      response: await api.get(`${path}/next?timeZone=UTC`),
      schema: goalNextSchema,
    });

    expect(next).toMatchObject({
      block: { stops: [{ lessonId: lesson.id, title: "Compare two ratios" }] },
      nextKey: `lesson:${lesson.id}`,
      status: "study",
    });

    await expect(
      db.$count(tables.studySessions, eq(tables.studySessions.goalId, goal.id)),
    ).resolves.toBe(0);

    const open = async () =>
      readBody({
        response: await api.post(`${path}/stops`, {
          data: { stopKey: `lesson:${lesson.id}`, timeZone: "UTC" },
        }),
        schema: startedStopSchema,
      });

    const starts = await Promise.all([open(), open()]);

    expect(starts).toMatchObject([
      { opening: { kind: "lesson" }, status: "started" },
      { opening: { kind: "lesson" }, status: "started" },
    ]);

    expect(starts[0]).toStrictEqual(starts[1]);

    await expect(
      db.$count(
        tables.studySessionBlocks,
        matching.studySessionBlocks({ session: { goalId: goal.id } }),
      ),
    ).resolves.toBe(1);

    await api.dispose();
  });

  test("skips a lesson into the plan's fold and adds it back where it was", async () => {
    const { api, userId } = await createBearerLearner({ baseURL, prefix: "goal-add-back" });

    const [goal, ...lessons] = await Promise.all([
      goalFixture({ timezone: "UTC", userId }),
      playableLessonFixture({ lesson: { title: "Read a ratio" } }),
      playableLessonFixture({ lesson: { title: "Compare two ratios" } }),
    ]);

    const skills = await Promise.all(
      lessons.map(({ lesson }) => skillFixture({ name: lesson.title })),
    );

    const plan = await planFixture({
      goalId: goal.id,
      graph: { skills: plannedSkills(skills) },
      inputsKey: "stages:2:test",
    });

    await Promise.all(
      lessons.flatMap(({ lesson }, position) => {
        const skillId = skills[position]?.id ?? "";

        return [
          lessonSkillFixture({ lessonId: lesson.id, skillId }),
          planItemFixture({
            lessonId: lesson.id,
            planId: plan.id,
            position,
            skillId,
            titleSnapshot: lesson.title,
          }),
        ];
      }),
    );

    const path = `/v1/goals/${goal.id}`;
    const key = `lesson:${lessons[0].lesson.id}`;

    const skipped = await readBody({
      response: await api.post(`${path}/stop-skips`, { data: { stopKey: key, timeZone: "UTC" } }),
      schema: skippedStopSchema,
    });

    expect(skipped).toMatchObject({
      next: { nextKey: `lesson:${lessons[1].lesson.id}` },
      status: "skipped",
    });

    const readPlan = async () =>
      readBody({ response: await api.get(`${path}/plan`), schema: planResponseSchema });

    const left = await readPlan();
    const [row] = left.skipped.rows;

    expect(row).toMatchObject({ lessons: 1 });

    const added = await api.post(`${path}/plan/additions`, { data: { key: row?.key } });

    expect(added.status()).toBe(200);

    const restored = await readPlan();

    expect(restored.skipped).toStrictEqual({ lessons: 0, rows: [] });

    expect(restored.stages).toMatchObject([
      { lessonsDone: 0, lessonsTotal: 1 },
      { lessonsDone: 0, lessonsTotal: 1 },
    ]);

    await api.dispose();
  });

  test("serves and grades a due word board without a bank item", async () => {
    const { api, userId } = await createBearerLearner({ baseURL, prefix: "review-words" });

    const [session, org] = await Promise.all([
      studySessionFixture({ userId }),
      organizationFixture(),
    ]);

    const pairs = await Promise.all(
      Object.entries({ agua: "water", casa: "house", pan: "bread" }).map(async ([left, right]) => {
        const { id: wordId } = await wordFixture({ organizationId: org.id, word: left });

        return { due: true, left, meaning: right, reviewedAt: null, right, stage: 0, wordId };
      }),
    );

    const itemId = randomUUID();
    const title = "Spanish → English";

    const block = await studySessionBlockFixture({
      kind: "review",
      payload: {
        capsules: [
          {
            format: "matchPairs",
            itemIds: [itemId],
            key: "wordMeanings",
            lessonId: null,
            skillIds: [],
            title,
          },
        ],
        daily: true,
        wordBoard: { id: itemId, language: "en", pairs, question: title, skillId: randomUUID() },
      },
      sessionId: session.id,
      startedAt: new Date(),
      status: "active",
    });

    const path = `/v1/study-sessions/${session.id}/blocks/${block.id}`;

    const detail = await readBody({
      response: await api.get(path),
      schema: studyBlockDetailResponseSchema,
    });

    const [question] = detail.questions;

    expect(question).toMatchObject({ capsuleKey: "wordMeanings", format: "matchPairs", itemId });

    const feedback = await readBody({
      response: await api.post(`${path}/answers`, {
        data: { answer: { matches: question?.key }, durationMs: 2000, itemId },
      }),
      schema: studyAnswerFeedbackResponseSchema,
    });

    expect(feedback).toMatchObject({ explanation: null, isCorrect: true, savedToNotebook: false });

    expect(
      await db.$count(tables.wordMeaningReviews, eq(tables.wordMeaningReviews.userId, userId)),
    ).toBe(pairs.length);

    await api.dispose();
  });

  test("records confused match pairs once after a review board is repaired", async () => {
    const { api, userId } = await createBearerLearner({ baseURL, prefix: "review-match" });
    const [session, skill] = await Promise.all([studySessionFixture({ userId }), skillFixture()]);

    const pairs = [
      { left: "Mars", right: "Planet" },
      { left: "Moon", right: "Satellite" },
    ];

    const item = await itemFixture({
      content: { pairs, question: "Match the names.", reason: "The Moon orbits Earth." },
      format: "matchPairs",
      skillId: skill.id,
    });

    const block = await studySessionBlockFixture({
      kind: "review",
      payload: {
        capsules: [
          {
            format: "matchPairs",
            itemIds: [item.id],
            key: `skill:${skill.id}`,
            lessonId: null,
            skillIds: [skill.id],
            title: skill.name,
          },
        ],
        skillIds: [skill.id],
      },
      sessionId: session.id,
      startedAt: new Date(),
      status: "active",
    });

    const path = `/v1/study-sessions/${session.id}/blocks/${block.id}`;

    const detail = await readBody({
      response: await api.get(path),
      schema: studyBlockDetailResponseSchema,
    });

    const [question] = detail.questions;

    if (!question?.right || !question.key) {
      throw new Error("The review did not serve a learning match");
    }

    expect(question.key.map((index) => question.right?.[index])).toStrictEqual([
      "Planet",
      "Satellite",
    ]);

    const miss = { left: 0, right: question.right.indexOf("Satellite") };

    const submit = (misses: (typeof miss)[], matches = question.key) =>
      api.post(`${path}/answers`, {
        data: { answer: { matches, misses }, durationMs: 2000, itemId: item.id },
      });

    const oversized = await Promise.all([
      submit(Array.from({ length: MAX_MATCH_MISSES + 1 }, () => miss)),
      submit(
        [],
        Array.from({ length: MAX_ANSWER_ENTRIES + 1 }, () => 0),
      ),
    ]);

    expect(oversized.map((response) => response.status())).toStrictEqual([400, 400]);

    const feedback = await readBody({
      response: await submit([miss]),
      schema: studyAnswerFeedbackResponseSchema,
    });

    expect(feedback).toMatchObject({ isCorrect: false, savedToNotebook: true });

    await submit([miss]);

    await expect(
      db.query.attempts.findMany({ where: { itemId: item.id, userId } }),
    ).resolves.toMatchObject([
      { answer: { matches: question.key, misses: [miss] }, isCorrect: false },
    ]);

    const mistake = foundRow(
      await db.query.mistakes.findFirst({ where: { itemId: item.id, userId } }),
    );

    expect(mistake.snapshot).toMatchObject({ answer: "Mars → Satellite" });

    await db
      .update(tables.mistakes)
      .set({ missedAt: new Date(Date.now() - MS_PER_DAY) })
      .where(eq(tables.mistakes.id, mistake.id));

    const notebook = await readBody({
      response: await api.get("/v1/me/mistake-practice?includeAllFormats=true&timeZone=UTC"),
      schema: mistakePracticeResponseSchema,
    });

    expect(notebook.practice).toMatchObject([
      { mistakeId: mistake.id, questions: [{ itemId: item.id }] },
    ]);

    const replay = notebook.practice[0]?.questions[0];

    expect(replay?.key?.map((index) => replay.right?.[index])).toStrictEqual([
      "Planet",
      "Satellite",
    ]);

    await api.dispose();
  });

  test("reads milestones and hides another learner's acknowledgment", async () => {
    const { api, userId } = await createBearerLearner({ baseURL, prefix: "study-milestones" });

    const milestone = foundRow(
      await db
        .insert(tables.milestones)
        .values({ key: "star", kind: "glasses", userId })
        .returning(),
    );

    const listed = await readBody({
      response: await api.get("/v1/me/milestones"),
      schema: milestoneListResponseSchema,
    });

    expect(listed.ceremony?.id).toBe(milestone.id);

    expect(listed).toMatchObject({
      glasses: expect.arrayContaining([
        { glasses: "round", owned: true },
        { glasses: "star", owned: true },
      ]),
      trophy: null,
      worn: "round",
    });

    const wins = await readBody({
      response: await api.get("/v1/me/milestones/wins"),
      schema: milestoneWinsResponseSchema,
    });

    expect(wins).toStrictEqual({ nextCursor: null, wins: [] });

    const invalidCursor = await api.get("/v1/me/milestones/wins?cursor=bad");

    expect(invalidCursor.status()).toBe(400);

    const viewed = await api.post(`/v1/me/milestones/${milestone.id}/views`);

    expect(viewed.status()).toBe(200);

    const stranger = await userFixture();

    const strangerMilestone = foundRow(
      await db
        .insert(tables.milestones)
        .values({ key: "badge", kind: "badge", userId: stranger.id })
        .returning(),
    );

    const hidden = await api.post(`/v1/me/milestones/${strangerMilestone.id}/views`);

    expect(hidden.status()).toBe(404);
  });

  test("reads the buddy for a learner with no goal", async () => {
    const { api } = await createBearerLearner({ baseURL, prefix: "buddy-no-goal" });

    const buddy = await readBody({
      response: await api.get("/v1/me/buddy?timeZone=UTC"),
      schema: buddyStatusResponseSchema,
    });

    expect(buddy.today).toBeNull();
  });

  test("reads the buddy with the active goal's day", async () => {
    const { api, userId } = await createBearerLearner({ baseURL, prefix: "buddy-goal" });

    const [goal, { lesson }] = await Promise.all([
      goalFixture({ timezone: "UTC", userId }),
      playableLessonFixture({ lesson: { title: "Read a supply curve" } }),
    ]);

    const plan = await planFixture({ goalId: goal.id, inputsKey: "stages:2:test" });

    await planItemFixture({ lessonId: lesson.id, planId: plan.id, titleSnapshot: lesson.title });

    const buddy = await readBody({
      response: await api.get("/v1/me/buddy?timeZone=UTC"),
      schema: buddyStatusResponseSchema,
    });

    expect(buddy.today?.goalId).toBe(goal.id);
  });
});
