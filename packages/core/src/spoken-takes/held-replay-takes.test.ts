import { prisma } from "@zoonk/db";
import {
  studySessionBlockFixture,
  studySessionFixture,
} from "@zoonk/testing/fixtures/study-sessions";
import { userFixture } from "@zoonk/testing/fixtures/users";
import { MS_PER_HOUR } from "@zoonk/utils/date";
import { isJsonObject } from "@zoonk/utils/json";
import { assert, describe, expect, it, vi } from "vitest";
import { finishMistakePractice } from "../mistakes/finish-mistake-practice";
import { getMistakePractice } from "../mistakes/get-mistake-practice";
import { SENTENCE, TIME_ZONE, sayInReplay, spokenMistake } from "./_test-utils/spoken-takes";
import { disputeSpokenTake } from "./dispute-spoken-take";
import { countAbandonedSpokenTakes } from "./spoken-take-sweeps";

const MISSED = "How much is the hent?";

async function abandonedReplay(ageHours: number) {
  const user = await userFixture();
  const { mistake, step } = await spokenMistake(user.id);

  const { attemptId } = await sayInReplay({
    heard: MISSED,
    mistakeId: mistake.id,
    stepId: step.id,
  });

  const { context } = await prisma.spokenTake.findUniqueOrThrow({ where: { id: attemptId } });
  const when = new Date(Date.now() - ageHours * MS_PER_HOUR);
  assert(isJsonObject(context));

  await prisma.spokenTake.update({
    data: { context: { ...context, answeredAt: when.toISOString() }, createdAt: when },
    where: { id: attemptId },
  });

  return { attemptId, userId: user.id, when };
}

describe("held replay takes", () => {
  it("sweep settles a standalone replay from the hour before yesterday's sweep", async () => {
    const { attemptId, userId, when } = await abandonedReplay(24.5);

    await countAbandonedSpokenTakes();

    await expect(prisma.attempt.findUnique({ where: { id: attemptId } })).resolves.toMatchObject({
      answeredAt: when,
      evidence: "replay",
      isCorrect: false,
    });

    await expect(
      prisma.learningEvent.findFirst({ where: { lessonKind: "mistakePractice", userId } }),
    ).resolves.toMatchObject({ incorrectAnswers: 1 });

    await expect(
      finishMistakePractice({ answerIds: [attemptId], ended: true, timeZone: TIME_ZONE }),
    ).resolves.toStrictEqual({ status: "invalid" });
  });

  it("a second wrong notebook replay settles the preceding take", async () => {
    const user = await userFixture();
    const [first, second] = await Promise.all([spokenMistake(user.id), spokenMistake(user.id)]);

    const roundId = crypto.randomUUID();

    const preceding = await sayInReplay({
      heard: MISSED,
      mistakeId: first.mistake.id,
      roundId,
      stepId: first.step.id,
    });

    const current = await sayInReplay({
      answerIds: [preceding.attemptId],
      heard: MISSED,
      mistakeId: second.mistake.id,
      roundId,
      stepId: second.step.id,
    });

    await expect(disputeSpokenTake({ takeId: preceding.attemptId })).resolves.toMatchObject({
      status: "counted",
    });

    await expect(disputeSpokenTake({ takeId: current.attemptId })).resolves.toMatchObject({
      status: "disputed",
    });

    await expect(
      getMistakePractice({ includeAllFormats: true, timeZone: TIME_ZONE }),
    ).resolves.toMatchObject({
      practice: [],
      progress: [
        { answerId: preceding.attemptId, disputed: false, verdict: "wrong" },
        { answerId: current.attemptId, disputed: true, verdict: "read" },
      ],
      roundId,
    });

    await expect(
      prisma.learningEvent.findFirst({ where: { lessonKind: "mistakePractice", userId: user.id } }),
    ).resolves.toMatchObject({ incorrectAnswers: 1 });
  });

  it("retrying a saved block answer leaves a later hold available", async () => {
    const user = await userFixture();

    const [first, second, session] = await Promise.all([
      spokenMistake(user.id),
      spokenMistake(user.id),
      studySessionFixture({ startedAt: new Date(), userId: user.id }),
    ]);

    const block = await studySessionBlockFixture({
      kind: "review",
      payload: { mistakeIds: [first.mistake.id, second.mistake.id] },
      sessionId: session.id,
      status: "active",
    });

    const earlier = {
      attemptId: crypto.randomUUID(),
      blockId: block.id,
      heard: SENTENCE,
      mistakeId: first.mistake.id,
      stepId: first.step.id,
    };

    const saved = await sayInReplay(earlier);

    const held = await sayInReplay({
      answerIds: [saved.attemptId],
      blockId: block.id,
      heard: MISSED,
      mistakeId: second.mistake.id,
      stepId: second.step.id,
    });

    const retry = await sayInReplay(earlier);

    expect(retry.attemptId).toBe(saved.attemptId);

    await expect(disputeSpokenTake({ takeId: held.attemptId })).resolves.toMatchObject({
      status: "disputed",
    });
  });

  it("retries an abandoned replay settlement after the attempt committed", async () => {
    const { attemptId, userId } = await abandonedReplay(2);
    const where = { lessonKind: "mistakePractice" as const, userId };
    const failure = "Connection lost while reading the run's recorded answers";
    const findMany = prisma.attempt.findMany.bind(prisma.attempt);

    // Interrupt the read after the real attempt transaction commits, without interrupting its write.
    const interrupted = vi.spyOn(prisma.attempt, "findMany").mockImplementation((args) => {
      const answer = args?.where?.answer;
      const ids = args?.where?.id;

      if (
        answer &&
        "path" in answer &&
        answer.path?.includes("practiceMistakeId") &&
        typeof ids === "object" &&
        Array.isArray(ids.in) &&
        ids.in.includes(attemptId)
      ) {
        throw new Error(failure);
      }

      return findMany(args);
    });

    try {
      await expect(countAbandonedSpokenTakes()).rejects.toThrow(failure);
    } finally {
      interrupted.mockRestore();
    }

    await expect(prisma.attempt.count({ where: { id: attemptId } })).resolves.toBe(1);
    await expect(prisma.learningEvent.count({ where })).resolves.toBe(0);

    await expect(disputeSpokenTake({ takeId: attemptId })).resolves.toMatchObject({
      status: "counted",
    });

    await Promise.all([countAbandonedSpokenTakes(), countAbandonedSpokenTakes()]);

    await expect(prisma.attempt.count({ where: { id: attemptId } })).resolves.toBe(1);

    await expect(prisma.learningEvent.findMany({ where })).resolves.toMatchObject([
      { incorrectAnswers: 1 },
    ]);

    await expect(prisma.spokenTake.count({ where: { id: attemptId } })).resolves.toBe(0);
  });
});
