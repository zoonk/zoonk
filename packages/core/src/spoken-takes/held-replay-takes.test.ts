import { prisma } from "@zoonk/db";
import { userFixture } from "@zoonk/testing/fixtures/users";
import { MS_PER_HOUR } from "@zoonk/utils/date";
import { isJsonObject } from "@zoonk/utils/json";
import { assert, describe, expect, it } from "vitest";
import { finishMistakePractice } from "../mistakes/finish-mistake-practice";
import { TIME_ZONE, sayInReplay, spokenMistake } from "./_test-utils/spoken-takes";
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

    const preceding = await sayInReplay({
      heard: MISSED,
      mistakeId: first.mistake.id,
      stepId: first.step.id,
    });

    const current = await sayInReplay({
      answerIds: [preceding.attemptId],
      heard: MISSED,
      mistakeId: second.mistake.id,
      stepId: second.step.id,
    });

    await expect(disputeSpokenTake({ takeId: preceding.attemptId })).resolves.toMatchObject({
      status: "counted",
    });

    await expect(disputeSpokenTake({ takeId: current.attemptId })).resolves.toMatchObject({
      status: "disputed",
    });

    await expect(
      prisma.learningEvent.findFirst({ where: { lessonKind: "mistakePractice", userId: user.id } }),
    ).resolves.toMatchObject({ incorrectAnswers: 1 });
  });
});
