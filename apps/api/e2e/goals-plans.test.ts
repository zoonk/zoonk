import { randomUUID } from "node:crypto";
import { request } from "@playwright/test";
import { planChangedSinceSchema } from "@zoonk/core/plans/plan-changed-since-contract";
import { prisma } from "@zoonk/db";
import { expect, test } from "@zoonk/e2e/fixtures";
import { courseFixture } from "@zoonk/testing/fixtures/courses";
import { goalFixture, planFixture, planItemFixture } from "@zoonk/testing/fixtures/goals";
import { libraryChapterFixture } from "@zoonk/testing/fixtures/library-chapters";
import {
  chapterLessonFixture,
  lessonSkillFixture,
  libraryLessonFixture,
} from "@zoonk/testing/fixtures/library-lessons";
import { skillFixture } from "@zoonk/testing/fixtures/skills";
import { userFixture } from "@zoonk/testing/fixtures/users";
import { MS_PER_DAY, MS_PER_HOUR } from "@zoonk/utils/date";
import {
  goalCreateResponseSchema,
  goalListResponseSchema,
  goalResponseSchema,
  goalUpdateResponseSchema,
} from "../src/lib/openapi/schemas/goals";
import { planLinkResponseSchema } from "../src/lib/openapi/schemas/plans";
import { createAuthenticatedApiContext } from "./helpers/auth";
import { readBody } from "./helpers/response";

const LESSONS = 12;
const LESSONS_PER_DAY = 4;

/** A fixed layout, not the planner's own: reads keep a layout the learner saw while its inputs stay the same. */
async function createPlannedGoal(userId: string) {
  const [course, chapter, skill] = await Promise.all([
    courseFixture({
      description: "Prices, shares and risk",
      title: `Stock market ${randomUUID()}`,
    }),
    libraryChapterFixture({ title: "How prices move" }),
    skillFixture({ name: "Read a stock quote" }),
  ]);

  const lessons = await Promise.all(
    Array.from({ length: LESSONS }, (_, index) =>
      libraryLessonFixture({
        estimatedMinutes: 3,
        homeChapterId: chapter.id,
        title: `Lesson ${index + 1}`,
      }),
    ),
  );

  await Promise.all(
    lessons.flatMap((lesson, position) => [
      chapterLessonFixture({ chapterId: chapter.id, lessonId: lesson.id, position }),
      lessonSkillFixture({ lessonId: lesson.id, skillId: skill.id }),
    ]),
  );

  const goal = await goalFixture({ dailyMinutes: 12, primaryCourseId: course.id, userId });
  const today = Math.floor(Date.now() / MS_PER_DAY) * MS_PER_DAY;
  const lastDay = new Date(today + (LESSONS / LESSONS_PER_DAY - 1) * MS_PER_DAY);

  const plan = await planFixture({
    goalId: goal.id,
    graph: {
      phases: [{ milestone: "Read the market's news", name: "The basics" }],
      skills: [
        {
          area: "Markets",
          lessons: LESSONS,
          name: skill.name,
          phase: 0,
          skillId: skill.id,
          weight: null,
        },
      ],
    },
    phases: [
      {
        endDate: lastDay.toISOString().slice(0, 10),
        kind: "learn",
        milestone: "Read the market's news",
        minutes: 0,
        name: "The basics",
        startDate: new Date(today).toISOString().slice(0, 10),
      },
    ],
  });

  await Promise.all([
    ...lessons.map((lesson, position) =>
      planItemFixture({
        lessonId: lesson.id,
        planId: plan.id,
        position,
        scheduledFor: new Date(today + Math.floor(position / LESSONS_PER_DAY) * MS_PER_DAY),
        skillId: skill.id,
        titleSnapshot: lesson.title,
      }),
    ),
    planItemFixture({
      kind: "boss",
      planId: plan.id,
      position: LESSONS,
      scheduledFor: lastDay,
      titleSnapshot: "The basics",
    }),
  ]);

  return { chapter, course, goal, plan, skill };
}

test.describe("Goals and plans API", () => {
  let baseURL: string;

  test.beforeAll(() => {
    baseURL = process.env.E2E_BASE_URL ?? "";
  });

  test.afterAll(async () => {
    await prisma.$disconnect();
  });

  test("requires authentication for goals and plans", async () => {
    const apiContext = await request.newContext({ baseURL });
    const goalId = randomUUID();

    const responses = await Promise.all([
      apiContext.get("/v1/goals"),
      apiContext.post("/v1/goals", {
        data: { goals: [{ kind: "learn", language: "en", prompt: "AI", title: "AI" }] },
      }),
      apiContext.get(`/v1/goals/${goalId}`),
      apiContext.patch(`/v1/goals/${goalId}`, { data: { title: "x" } }),
      apiContext.get(`/v1/goals/${goalId}/plan`),
      apiContext.get(`/v1/goals/${goalId}/plan/changed-since?since=${new Date().toISOString()}`),
      apiContext.post(`/v1/goals/${goalId}/plan/changes`, {
        data: { operations: [{ bias: "morePractice", kind: "setPracticeBias" }] },
      }),
      apiContext.post(`/v1/goals/${goalId}/plan/changes/${randomUUID()}`, {
        data: { status: "undone" },
      }),
      apiContext.post(`/v1/plan-links/${randomUUID()}/goals`, { data: {} }),
    ]);

    expect(responses.map((response) => response.status())).toStrictEqual(responses.map(() => 401));

    await apiContext.dispose();
  });

  test("refuses calendar moves through path changes and previews", async () => {
    const { apiContext, user } = await createAuthenticatedApiContext({
      baseURL,
      prefix: "move-date",
    });

    const { goal, plan } = await createPlannedGoal(user.id);
    const day = new Date().toISOString().slice(0, 10);
    const data = { operations: [{ from: day, kind: "moveWeeklyEvent", to: day }], timeZone: "UTC" };
    const before = await prisma.plan.findUniqueOrThrow({ where: { id: plan.id } });

    await Promise.all(
      ["changes", "change-previews"].map(async (endpoint) => {
        const response = await apiContext.post(`/v1/goals/${goal.id}/plan/${endpoint}`, { data });

        expect(response.status()).toBe(400);

        expect(await response.json()).toMatchObject({ error: { code: "VALIDATION_ERROR" } });
      }),
    );

    await expect(prisma.plan.findUniqueOrThrow({ where: { id: plan.id } })).resolves.toStrictEqual(
      before,
    );

    await expect(prisma.planChange.count({ where: { planId: plan.id } })).resolves.toBe(0);

    await apiContext.dispose();
  });

  test("creates a goal and lists it as the main goal", async () => {
    const { apiContext, user } = await createAuthenticatedApiContext({
      baseURL,
      prefix: "goals-create",
    });

    const created = await readBody({
      response: await apiContext.post("/v1/goals", {
        data: {
          goals: [
            {
              kind: "language",
              language: "pt",
              prompt: "Inglês",
              targetLanguage: "en",
              title: "English",
            },
          ],
          timeZone: "America/Sao_Paulo",
        },
      }),
      schema: goalCreateResponseSchema,
      status: 201,
    });

    expect(created).toMatchObject({
      goals: [{ examDate: null, isActive: true, kind: "language" }],
      refused: [],
      research: [],
    });

    const list = await readBody({
      response: await apiContext.get("/v1/goals"),
      schema: goalListResponseSchema,
    });

    expect(list).toMatchObject({ activeGoalId: created.goals[0]?.id });

    await Promise.all([goalFixture({ userId: user.id }), goalFixture({ userId: user.id })]);

    const fourth = await apiContext.post("/v1/goals", {
      data: {
        goals: [{ kind: "learn", language: "pt", prompt: "Astronomia", title: "Astronomia" }],
      },
    });

    expect(fourth.status()).toBe(429);
    await expect(fourth.json()).resolves.toMatchObject({ error: { code: "GOAL_LIMIT_REACHED" } });

    const invalid = await apiContext.post("/v1/goals", { data: { dailyMinutes: 1, goals: [] } });

    expect(invalid.status()).toBe(400);

    await apiContext.dispose();
  });

  test("applies a content edit and undoes the same change only once", async () => {
    const { apiContext, user } = await createAuthenticatedApiContext({
      baseURL,
      prefix: "path-edit",
    });

    const { goal, plan } = await createPlannedGoal(user.id);
    const path = `/v1/goals/${goal.id}/plan`;
    const data = { operations: [{ bias: "morePractice", kind: "setPracticeBias" }] };

    const preview = await apiContext.post(`${path}/change-previews`, { data });

    expect(preview.status()).toBe(200);

    await expect(preview.json()).resolves.toMatchObject({
      effect: {
        lessonsAdded: expect.any(Number),
        lessonsRemoved: expect.any(Number),
        topics: expect.any(Array),
      },
      ready: true,
      unchanged: false,
    });

    await expect(prisma.planChange.count({ where: { planId: plan.id } })).resolves.toBe(0);

    const changeResult = await apiContext.post(`${path}/changes`, { data });

    expect(changeResult.status()).toBe(200);

    const changed = await changeResult.json();

    expect(changed).toMatchObject({
      change: {
        canUndo: true,
        effect: { lessonsAdded: 0, lessonsRemoved: 0, topics: [] },
        kind: "edited",
        lessonsKnown: 0,
        status: "applied",
      },
      status: "applied",
    });

    const changePath = `${path}/changes/${changed.change.id}`;
    const undone = await apiContext.post(changePath, { data: { status: "undone" } });

    expect(undone.status()).toBe(200);

    await expect(undone.json()).resolves.toMatchObject({ canUndo: false, status: "undone" });

    const repeated = await apiContext.post(changePath, { data: { status: "undone" } });

    expect(repeated.status()).toBe(409);

    await apiContext.dispose();
  });

  test("says whether a plan changed since the client read it, for a screen waiting on lessons", async () => {
    const [{ apiContext, user }, stranger] = await Promise.all([
      createAuthenticatedApiContext({ baseURL, prefix: "plans-changed-since" }),
      userFixture(),
    ]);

    const [{ goal }, other] = await Promise.all([
      createPlannedGoal(user.id),
      createPlannedGoal(stranger.id),
    ]);

    const before = new Date(Date.now() - MS_PER_HOUR).toISOString();
    const after = new Date(Date.now() + 5000).toISOString();
    const path = `/v1/goals/${goal.id}/plan/changed-since`;

    const [changed, unchanged, today, invalidTime, invalidWatch, missing, hidden] =
      await Promise.all([
        apiContext.get(`${path}?since=${before}`),
        apiContext.get(`${path}?since=${after}`),
        apiContext.get(`${path}?since=${after}&watch=today`),
        apiContext.get(`${path}?since=yesterday`),
        apiContext.get(`${path}?since=${after}&watch=week`),
        apiContext.get(path),
        apiContext.get(`/v1/goals/${other.goal.id}/plan/changed-since?since=${before}`),
      ]);

    await expect(
      readBody({ response: changed, schema: planChangedSinceSchema }),
    ).resolves.toStrictEqual({ changed: true });

    await expect(
      readBody({ response: unchanged, schema: planChangedSinceSchema }),
    ).resolves.toStrictEqual({ changed: false });

    await expect(
      readBody({ response: today, schema: planChangedSinceSchema }),
    ).resolves.toStrictEqual({ changed: false });

    expect(
      [invalidTime, invalidWatch, missing, hidden].map((response) => response.status()),
    ).toStrictEqual([400, 400, 400, 404]);

    await apiContext.dispose();
  });

  test("renames a goal while keeping its curriculum", async () => {
    const { apiContext, user } = await createAuthenticatedApiContext({
      baseURL,
      prefix: "goal-rename",
    });

    const { goal, plan } = await createPlannedGoal(user.id);
    const before = await prisma.plan.findUniqueOrThrow({ where: { id: plan.id } });

    const renamed = await readBody({
      response: await apiContext.patch(`/v1/goals/${goal.id}`, {
        data: { displayName: "  My markets  " },
      }),
      schema: goalUpdateResponseSchema,
    });

    expect(renamed).toMatchObject({ goal: { displayName: "My markets", title: goal.title } });

    const blank = await apiContext.patch(`/v1/goals/${goal.id}`, { data: { displayName: "  " } });

    expect(blank.status()).toBe(400);

    await expect(
      readBody({
        response: await apiContext.get(`/v1/goals/${goal.id}`),
        schema: goalResponseSchema,
      }),
    ).resolves.toMatchObject({ displayName: "My markets", title: goal.title });

    await expect(prisma.plan.findUniqueOrThrow({ where: { id: plan.id } })).resolves.toMatchObject({
      goalId: before.goalId,
      graph: before.graph,
    });

    await apiContext.dispose();
  });

  test("edits goal metadata, leaves timing intact, and hides other learners’ goals", async () => {
    const [{ apiContext, user }, stranger] = await Promise.all([
      createAuthenticatedApiContext({ baseURL, prefix: "goals-update" }),
      userFixture(),
    ]);

    const [{ goal }, other] = await Promise.all([
      createPlannedGoal(user.id),
      createPlannedGoal(stranger.id),
    ]);

    const updated = await readBody({
      response: await apiContext.patch(`/v1/goals/${goal.id}`, { data: { title: "Markets" } }),
      schema: goalUpdateResponseSchema,
    });

    expect(updated).toMatchObject({ goal: { title: "Markets" } });

    // A plan reaches 3,650 days ahead: eleven years is past it.
    const tooFar = `${new Date().getUTCFullYear() + 11}-01-01`;

    const [read, hidden, hiddenPlan, pastDate, farDate] = await Promise.all([
      apiContext.get(`/v1/goals/${goal.id}`),
      apiContext.get(`/v1/goals/${other.goal.id}`),
      apiContext.get(`/v1/goals/${other.goal.id}/plan`),
      apiContext.patch(`/v1/goals/${goal.id}`, { data: { targetDate: "2020-01-01" } }),
      apiContext.patch(`/v1/goals/${goal.id}`, { data: { targetDate: tooFar } }),
    ]);

    await expect(readBody({ response: read, schema: goalResponseSchema })).resolves.toMatchObject({
      title: "Markets",
    });

    expect(hidden.status()).toBe(404);
    expect(hiddenPlan.status()).toBe(404);
    expect(pastDate.status()).toBe(422);
    expect(farDate.status()).toBe(422);

    await expect(farDate.json()).resolves.toMatchObject({
      error: { code: "PLAN_CHANGE_INVALID", details: { reason: "notExam" } },
    });

    await apiContext.dispose();
  });

  test("shares a plan's outline through its link and starts a visitor's own goal from it", async () => {
    const [owner, { apiContext: visitor, user }] = await Promise.all([
      userFixture(),
      createAuthenticatedApiContext({ baseURL, prefix: "plan-link" }),
    ]);

    const { course, goal, plan } = await createPlannedGoal(owner.id);
    const anonymous = await request.newContext({ baseURL });

    const outline = await readBody({
      response: await anonymous.get(`/v1/plan-links/${plan.id}`),
      schema: planLinkResponseSchema,
    });

    expect(outline).toMatchObject({
      outline: {
        phases: [{ name: "The basics" }],
        skillCount: 1,
        subject: { title: course.title },
      },
      owner: null,
    });

    expect(JSON.stringify(outline)).not.toContain(goal.id);

    const started = await readBody({
      response: await visitor.post(`/v1/plan-links/${plan.id}/goals`, { data: {} }),
      schema: goalResponseSchema,
      status: 201,
    });

    expect(started).toMatchObject({
      isActive: true,
      primaryCourseId: course.id,
      title: course.title,
    });

    await expect(prisma.goal.count({ where: { id: started.id, userId: user.id } })).resolves.toBe(
      1,
    );

    const missing = await anonymous.get(`/v1/plan-links/${randomUUID()}`);

    expect(missing.status()).toBe(404);

    await Promise.all([anonymous.dispose(), visitor.dispose()]);
  });
});
