import { randomUUID } from "node:crypto";
import { request } from "@playwright/test";
import { closeDatabase, db, matching, tables } from "@zoonk/db";
import { expect, test } from "@zoonk/e2e/fixtures";
import { uniqueTag } from "@zoonk/e2e/unique-tag";
import { languageGoalFixture } from "@zoonk/testing/fixtures/language";
import { attemptFixture } from "@zoonk/testing/fixtures/learner";
import { aiOrganizationFixture } from "@zoonk/testing/fixtures/orgs";
import { userProgressFixture } from "@zoonk/testing/fixtures/progress";
import { pronunciationReviewFixture } from "@zoonk/testing/fixtures/pronunciation-reviews";
import { ONE_SECOND_RECORDING } from "@zoonk/testing/fixtures/recordings";
import { studySessionFixture } from "@zoonk/testing/fixtures/study-sessions";
import { wordFixture } from "@zoonk/testing/fixtures/words";
import { MS_PER_DAY } from "@zoonk/utils/date";
import { createAuthenticatedApiContext } from "./helpers/auth";

const RECORDING = {
  buffer: Buffer.from(ONE_SECOND_RECORDING),
  mimeType: "audio/webm",
  name: "word.webm",
};

async function learnerWithReviews(userId: string) {
  const [{ goal }, organization] = await Promise.all([
    languageGoalFixture({ userId }),
    aiOrganizationFixture(),
  ]);

  const [due, later] = await Promise.all([
    wordFixture({
      audioUrl: "https://audio.test/rent.mp3",
      organizationId: organization.id,
      targetLanguage: "en",
      word: `rent-${uniqueTag()}`,
    }),
    wordFixture({ organizationId: organization.id, targetLanguage: "en" }),
  ]);

  await db
    .insert(tables.wordPronunciations)
    .values({ pronunciation: "RÉNT", tip: "O r é suave.", userLanguage: "pt", wordId: due.id });

  const [review] = await Promise.all([
    pronunciationReviewFixture({ userId, wordId: due.id }),
    pronunciationReviewFixture({
      dueAt: new Date(Date.now() + MS_PER_DAY),
      userId,
      wordId: later.id,
    }),
  ]);

  return { due, goal, review };
}

test.describe("Pronunciation reviews API", () => {
  let baseURL: string;

  test.beforeAll(() => {
    baseURL = process.env.E2E_BASE_URL ?? "";
  });

  test.afterAll(async () => {
    await closeDatabase();
  });

  test("requires authentication", async () => {
    const apiContext = await request.newContext({ baseURL });

    const responses = await Promise.all([
      apiContext.get(`/v1/goals/${randomUUID()}/pronunciation-reviews`),
      apiContext.post(`/v1/pronunciation-reviews/${randomUUID()}/answers`, {
        multipart: {
          attemptId: randomUUID(),
          audio: RECORDING,
          durationMs: "900",
          goalId: randomUUID(),
          roundId: randomUUID(),
        },
      }),
      apiContext.post(`/v1/pronunciation-rounds/${randomUUID()}/completions`, {
        data: { goalId: randomUUID() },
      }),
    ]);

    expect(responses.map((response) => response.status())).toStrictEqual([401, 401, 401]);

    await apiContext.dispose();
  });

  test("rejects audio it can't grade and another learner's review", async () => {
    const [{ apiContext, user }, owner] = await Promise.all([
      createAuthenticatedApiContext({ baseURL, prefix: "pronunciation-answer" }),
      createAuthenticatedApiContext({ baseURL, prefix: "pronunciation-owner" }),
    ]);

    const [{ goal, review }, { review: foreign }] = await Promise.all([
      learnerWithReviews(user.id),
      learnerWithReviews(owner.user.id),
    ]);

    const roundId = randomUUID();

    const [noAudio, badFormat, notMine] = await Promise.all([
      apiContext.post(`/v1/pronunciation-reviews/${review.id}/answers`, {
        multipart: { attemptId: randomUUID(), durationMs: "900", goalId: goal.id, roundId },
      }),
      apiContext.post(`/v1/pronunciation-reviews/${review.id}/answers`, {
        multipart: {
          attemptId: randomUUID(),
          audio: { ...RECORDING, mimeType: "video/mp4", name: "word.mp4" },
          durationMs: "900",
          goalId: goal.id,
          roundId,
        },
      }),
      apiContext.post(`/v1/pronunciation-reviews/${foreign.id}/answers`, {
        multipart: {
          attemptId: randomUUID(),
          audio: RECORDING,
          durationMs: "900",
          goalId: goal.id,
          roundId,
        },
      }),
    ]);

    expect(noAudio.status()).toBe(400);
    expect(badFormat.status()).toBe(400);
    expect(await badFormat.json()).toMatchObject({ error: { code: "INVALID_AUDIO" } });
    expect(notMine.status()).toBe(404);

    await Promise.all([apiContext.dispose(), owner.apiContext.dispose()]);
  });

  test("counts a round once and refuses a round with no answers", async () => {
    const { apiContext, user } = await createAuthenticatedApiContext({
      baseURL,
      prefix: "pronunciation-round",
    });

    const { goal, review } = await learnerWithReviews(user.id);
    const roundId = randomUUID();

    await userProgressFixture({ totalBrainPower: 249n, userId: user.id });

    await studySessionFixture({
      goalId: goal.id,
      missions: {
        picks: [{ anchor: {}, kind: "pronunciation", opens: { kind: "pronunciation" }, total: 1 }],
        version: 1,
      },
      userId: user.id,
    });

    await Promise.all(
      [false, true].map((isCorrect) =>
        attemptFixture({
          answer: { kind: "spoken", pronunciationReviewId: review.id, roundId, transcript: "rent" },
          answeredAt: new Date(Date.now() - (isCorrect ? 0 : 2000)),
          durationMs: 1500,
          isCorrect,
          targetLanguage: "en",
          userId: user.id,
        }),
      ),
    );

    const body = { goalId: goal.id, timeZone: "UTC" };

    const first = await apiContext.post(`/v1/pronunciation-rounds/${roundId}/completions`, {
      data: body,
    });

    const again = await apiContext.post(`/v1/pronunciation-rounds/${roundId}/completions`, {
      data: body,
    });

    const empty = await apiContext.post(`/v1/pronunciation-rounds/${randomUUID()}/completions`, {
      data: body,
    });

    expect(first.status()).toBe(200);

    const completed = await first.json();

    expect(completed).toMatchObject({
      brainPower: 2,
      correct: 1,
      missionMoment: {
        completed: ["pronunciation"],
        missions: [{ kind: "pronunciation", status: "done" }],
      },
      reached: { level: { brainPower: 251, color: "white", level: 2 } },
      total: 1,
      week: { kind: "week" },
    });

    await expect(
      db.query.learningEvents.findMany({
        columns: { brainPower: true },
        where: { lessonKind: "pronunciationReview", userId: user.id },
      }),
    ).resolves.toStrictEqual([{ brainPower: 2 }]);

    expect(await again.json()).toStrictEqual({
      ...completed,
      reached: { energy: null, level: null },
    });

    expect(empty.status()).toBe(422);

    await expect(
      db.$count(
        tables.learningEvents,
        matching.learningEvents({ lessonKind: "pronunciationReview", userId: user.id }),
      ),
    ).resolves.toBe(1);

    await apiContext.dispose();
  });
});
