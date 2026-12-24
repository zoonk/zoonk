import { countRows, found, prisma } from "@zoonk/db";
import { beforeNextStatement } from "@zoonk/testing/before-next-statement";
import {
  studySessionBlockFixture,
  studySessionFixture,
} from "@zoonk/testing/fixtures/study-sessions";
import { userFixture } from "@zoonk/testing/fixtures/users";
import { MS_PER_HOUR } from "@zoonk/utils/date";
import { isJsonObject } from "@zoonk/utils/json";
import { assert, describe, expect, it } from "vitest";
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

  const { context } = await prisma.orm.public.SpokenTake.where({ id: attemptId }).firstOrThrow();
  const when = new Date(Date.now() - ageHours * MS_PER_HOUR);
  assert(isJsonObject(context));

  await found(
    prisma.orm.public.SpokenTake.where({ id: attemptId }).updateAll({
      context: { ...context, answeredAt: when.toISOString() },
      createdAt: when,
    }),
  );

  return { attemptId, userId: user.id, when };
}

describe("held replay takes", () => {
  it("sweep settles a standalone replay from the hour before yesterday's sweep", async () => {
    const { attemptId, userId, when } = await abandonedReplay(24.5);

    await countAbandonedSpokenTakes();

    await expect(prisma.orm.public.Attempt.where({ id: attemptId }).first()).resolves.toMatchObject(
      { answeredAt: when, evidence: "replay", isCorrect: false },
    );

    await expect(
      prisma.orm.public.LearningEvent.where({ lessonKind: "mistakePractice", userId }).first(),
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
      prisma.orm.public.LearningEvent.where({
        lessonKind: "mistakePractice",
        userId: user.id,
      }).first(),
    ).resolves.toMatchObject({ incorrectAnswers: 1 });
  });

  it("retrying a saved block answer leaves a later hold available", async () => {
    const user = await userFixture();

    const [first, second, session] = await Promise.all([
      spokenMistake(user.id),
      spokenMistake(user.id),
      studySessionFixture({ userId: user.id }),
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

    // Interrupt the read after the real attempt transaction commits, without interrupting its write.
    beforeNextStatement(
      /^SELECT .*"evidence".*FROM "public"\."attempts".*"answered_at" >= /su,
      () => {
        throw new Error(failure);
      },
    );

    await expect(countAbandonedSpokenTakes()).rejects.toThrow(failure);

    await expect(countRows(prisma.orm.public.Attempt.where({ id: attemptId }))).resolves.toBe(1);
    await expect(countRows(prisma.orm.public.LearningEvent.where(where))).resolves.toBe(0);

    await expect(disputeSpokenTake({ takeId: attemptId })).resolves.toMatchObject({
      status: "counted",
    });

    await Promise.all([countAbandonedSpokenTakes(), countAbandonedSpokenTakes()]);

    await expect(countRows(prisma.orm.public.Attempt.where({ id: attemptId }))).resolves.toBe(1);

    await expect(prisma.orm.public.LearningEvent.where(where).all()).resolves.toMatchObject([
      { incorrectAnswers: 1 },
    ]);

    await expect(countRows(prisma.orm.public.SpokenTake.where({ id: attemptId }))).resolves.toBe(0);
  });
});
