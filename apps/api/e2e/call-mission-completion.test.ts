import { prisma } from "@zoonk/db";
import { expect, test } from "@zoonk/e2e/fixtures";
import { RENTING_SCENARIO, languageGoalFixture } from "@zoonk/testing/fixtures/language";
import { learningEventFixture } from "@zoonk/testing/fixtures/learning-events";
import { studySessionFixture } from "@zoonk/testing/fixtures/study-sessions";
import { callCompletionResponseSchema } from "../src/lib/openapi/schemas/language";
import { createBearerLearner } from "./helpers/bearer";
import { readBody } from "./helpers/response";

test("a completed call's HTTP retry returns the same mission moment and studied week", async () => {
  const learner = await createBearerLearner({
    baseURL: process.env.E2E_BASE_URL ?? "",
    prefix: "call-mission",
  });

  try {
    const { goal, renting } = await languageGoalFixture({ userId: learner.userId });

    const [call, day] = await Promise.all([
      prisma.languageConversation.create({
        data: {
          chapterId: renting.id,
          endedAt: new Date(),
          goalId: goal.id,
          kind: "practice",
          language: "en",
          level: "A2",
          minutes: 2,
          scenario: RENTING_SCENARIO,
          spokenSeconds: 30,
          status: "completed",
          targetLanguage: "en",
          titleSnapshot: "A renting call",
          userId: learner.userId,
        },
      }),
      studySessionFixture({
        goalId: goal.id,
        missions: {
          picks: [{ anchor: { chapterId: renting.id }, kind: "call", total: 1 }],
          version: 1,
        },
        userId: learner.userId,
      }),
    ]);

    const [connection] = await Promise.all([
      prisma.liveCallConnection.create({
        data: {
          conversationId: call.id,
          costMicros: 0,
          deadlineAt: new Date(),
          endedAt: new Date(),
          heldSeconds: 0,
          state: "ended",
          userId: learner.userId,
        },
      }),
      learningEventFixture({
        brainPower: 0,
        contentIds: { conversationId: call.id },
        endedAt: call.endedAt ?? new Date(),
        goalId: goal.id,
        kind: "conversation",
        seconds: 30,
        userId: learner.userId,
      }),
    ]);

    const path = `/v1/language-conversations/${call.id}/completions`;

    const data = {
      connectionId: connection.id,
      spokenSeconds: 30,
      timeZone: "UTC",
      turns: [],
      usedHelp: false,
    };

    const first = await readBody({
      response: await learner.api.post(path, { data }),
      schema: callCompletionResponseSchema,
      status: 200,
    });

    expect(first.missionMoment).toMatchObject({
      completed: ["call"],
      fullMeal: { bonus: 0, paid: false },
      missions: [{ kind: "call", status: "done" }],
    });

    const replay = await readBody({
      response: await learner.api.post(path, { data }),
      schema: callCompletionResponseSchema,
      status: 200,
    });

    expect(first.week).toMatchObject({ kind: "week" });
    expect(replay).toStrictEqual(first);

    await expect(
      prisma.studySession.findUniqueOrThrow({ where: { id: day.id } }),
    ).resolves.toMatchObject({ fullMealAt: null });

    await expect(
      prisma.userProgress.findUniqueOrThrow({ where: { userId: learner.userId } }),
    ).resolves.toMatchObject({ totalBrainPower: 0n });
  } finally {
    await learner.api.dispose();
  }
});
