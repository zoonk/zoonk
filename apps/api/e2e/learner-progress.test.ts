import { type APIRequestContext, type APIResponse, request } from "@playwright/test";
import { closeDatabase } from "@zoonk/db";
import { expect, test } from "@zoonk/e2e/fixtures";
import { learningEventFixture } from "@zoonk/testing/fixtures/learning-events";
import { dailyProgressFixtureMany, userProgressFixture } from "@zoonk/testing/fixtures/progress";
import { userFixture } from "@zoonk/testing/fixtures/users";
import { MS_PER_DAY } from "@zoonk/utils/date";
import { type ZodType } from "zod";
import {
  currentUserActivityResponseSchema,
  currentUserEnergyResponseSchema,
  currentUserLevelResponseSchema,
  currentUserProgressResponseSchema,
  currentUserScorePatternsResponseSchema,
  currentUserScoreResponseSchema,
} from "../src/lib/openapi/schemas/current-user-progress";
import { weeklyRecapResponseSchema } from "../src/lib/openapi/schemas/milestones";
import { createAuthenticatedApiContext } from "./helpers/auth";

const PROGRESS_PATHS = [
  "/v1/me/progress",
  "/v1/me/progress/activity",
  "/v1/me/progress/energy",
  "/v1/me/progress/level",
  "/v1/me/progress/score",
  "/v1/me/progress/score/patterns",
] as const;

const LOGICAL_DATE_PATTERN = /^\d{4}-\d{2}-\d{2}$/u;

const WEEKDAYS = [
  "sunday",
  "monday",
  "tuesday",
  "wednesday",
  "thursday",
  "friday",
  "saturday",
] as const;

/** Progress reads take their windows from the request clock and accept no date override. */
function getCurrentUtcDate(): Date {
  const current = new Date();
  return new Date(Date.UTC(current.getUTCFullYear(), current.getUTCMonth(), current.getUTCDate()));
}

async function getSuccessfulBody<Body>({
  response,
  schema,
}: {
  response: APIResponse;
  schema: ZodType<Body>;
}): Promise<Body> {
  expect(response.status()).toBe(200);

  return schema.parse(await getResponseBody(response));
}

async function getResponseBody(response: APIResponse): Promise<unknown> {
  const body: unknown = await response.json();
  return body;
}

async function getProgressResponses(apiContext: APIRequestContext) {
  return Promise.all([
    apiContext.get(PROGRESS_PATHS[0]),
    apiContext.get(PROGRESS_PATHS[1]),
    apiContext.get(PROGRESS_PATHS[2]),
    apiContext.get(PROGRESS_PATHS[3]),
    apiContext.get(PROGRESS_PATHS[4]),
    apiContext.get(PROGRESS_PATHS[5]),
  ]);
}

async function createBearerProgressContext({
  baseURL,
  prefix,
}: {
  baseURL: string;
  prefix: string;
}): Promise<{ apiContext: APIRequestContext; cookieContext: APIRequestContext; userId: string }> {
  const authenticated = await createAuthenticatedApiContext({ baseURL, prefix });

  const apiContext = await request.newContext({
    baseURL,
    extraHTTPHeaders: {
      Authorization: `Bearer ${authenticated.token}`,
      "x-vercel-ip-timezone": "UTC",
    },
  });

  return { apiContext, cookieContext: authenticated.apiContext, userId: authenticated.user.id };
}

async function createPopulatedProgress({ userId }: { userId: string }) {
  const today = getCurrentUtcDate();
  const previousDay = new Date(today.getTime() - MS_PER_DAY);
  const otherUser = await userFixture();

  await Promise.all([
    userProgressFixture({
      currentEnergy: 80,
      lastActiveAt: today,
      totalBrainPower: 15_000n,
      userId,
    }),
    userProgressFixture({
      currentEnergy: 100,
      lastActiveAt: today,
      totalBrainPower: 999_999n,
      userId: otherUser.id,
    }),
    dailyProgressFixtureMany([
      {
        brainPowerEarned: 500,
        correctAnswers: 9,
        date: today,
        energyAtEnd: 80,
        incorrectAnswers: 3,
        lessonsCompleted: 2,
        timeSpentSeconds: 120,
        userId,
      },
      {
        brainPowerEarned: 9999,
        correctAnswers: 100,
        date: previousDay,
        energyAtEnd: 100,
        lessonsCompleted: 10,
        timeSpentSeconds: 9999,
        userId: otherUser.id,
      },
    ]),
    learningEventFixture({
      correctAnswers: 10,
      endedAt: today,
      hour: 9,
      localDate: today,
      seconds: 120,
      userId,
    }),
    learningEventFixture({
      correctAnswers: 100,
      endedAt: previousDay,
      hour: 21,
      localDate: today,
      seconds: 9999,
      userId: otherUser.id,
    }),
  ]);

  return { today };
}

test.describe("Learner Progress API", () => {
  let baseURL: string;

  test.beforeAll(() => {
    baseURL = process.env.E2E_BASE_URL ?? "";
  });

  test.afterAll(async () => {
    await closeDatabase();
  });

  test("requires authentication for every current-user progress resource", async () => {
    const apiContext = await request.newContext({ baseURL });
    const responses = await Promise.all(PROGRESS_PATHS.map((path) => apiContext.get(path)));
    const bodies = await Promise.all(responses.map((response) => getResponseBody(response)));

    for (const [index, response] of responses.entries()) {
      expect(response.status()).toBe(401);
      expect(bodies[index]).toMatchObject({ error: { code: "UNAUTHORIZED" } });
    }

    await apiContext.dispose();
  });

  test("returns caller-scoped progress and serializes calendar dates without timestamps", async () => {
    const { apiContext, cookieContext, userId } = await createBearerProgressContext({
      baseURL,
      prefix: "progress-populated",
    });

    const { today } = await createPopulatedProgress({ userId });

    const [summary, activity, energy, level, score, patterns] =
      await getProgressResponses(apiContext);

    const [summaryBody, activityBody, energyBody, levelBody, scoreBody, patternsBody] =
      await Promise.all([
        getSuccessfulBody({ response: summary, schema: currentUserProgressResponseSchema }),
        getSuccessfulBody({ response: activity, schema: currentUserActivityResponseSchema }),
        getSuccessfulBody({ response: energy, schema: currentUserEnergyResponseSchema }),
        getSuccessfulBody({ response: level, schema: currentUserLevelResponseSchema }),
        getSuccessfulBody({ response: score, schema: currentUserScoreResponseSchema }),
        getSuccessfulBody({ response: patterns, schema: currentUserScorePatternsResponseSchema }),
      ]);

    expect(summaryBody).toMatchObject({
      activity: { learningDays: 1, totalLearningSeconds: 120, totalLessonCompletions: 2 },
      energy: { currentEnergy: 80 },
      level: { belt: "orange", level: 8, totalBrainPower: 15_000 },
      score: { correctAnswers: 9, incorrectAnswers: 3, score: 75, totalAnswers: 12 },
      scorePatterns: {
        strongestTime: { period: "morning", totalAnswers: 10 },
        strongestWeekday: { dayOfWeek: WEEKDAYS[today.getUTCDay()], totalAnswers: 12 },
      },
    });

    const date = today.toISOString().slice(0, 10);

    expect(activityBody.activity.days.at(-1)).toStrictEqual({
      date,
      lessonCompletions: 2,
      studied: true,
      timeSpentSeconds: 120,
    });

    const recap = await getSuccessfulBody({
      response: await apiContext.get(`/v1/me/weekly-recap?weekStart=${date}&timeZone=UTC`),
      schema: weeklyRecapResponseSchema,
    });

    expect(recap.days.find((day) => day.date === date)?.studied).toBe(true);

    expect(energyBody.energy).toMatchObject({
      currentEnergy: 80,
      insights: { averageEnergy: 80, fullEnergyDays: 0 },
    });

    expect(energyBody.energy?.days.at(-1)?.date).toMatch(LOGICAL_DATE_PATTERN);
    expect(levelBody.level).toMatchObject({ belt: "orange", level: 8, totalBrainPower: 15_000 });

    expect(patternsBody.patterns?.weekdays).toContainEqual(
      expect.objectContaining({
        best: false,
        dayOfWeek: WEEKDAYS[today.getUTCDay()],
        percent: 75,
        totalAnswers: 12,
      }),
    );

    expect(patternsBody.patterns?.dayVerdict.kind).toBe("notEnough");
    expect(scoreBody.score).toMatchObject({ score: 75, totalAnswers: 12 });
    expect(scoreBody.score?.periodStart).toMatch(LOGICAL_DATE_PATTERN);
    expect(scoreBody.score?.periodEnd).toMatch(LOGICAL_DATE_PATTERN);
    expect(scoreBody.score?.dataPoints.at(-1)?.date).toMatch(LOGICAL_DATE_PATTERN);

    await Promise.all([apiContext.dispose(), cookieContext.dispose()]);
  });
});
