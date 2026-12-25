import { type Filter, db, eq, foundRow, matching, tables } from "@zoonk/db";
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

  const { context } = foundRow(await db.query.spokenTakes.findFirst({ where: { id: attemptId } }));
  const when = new Date(Date.now() - ageHours * MS_PER_HOUR);
  assert(isJsonObject(context));

  await db
    .update(tables.spokenTakes)
    .set({ context: { ...context, answeredAt: when.toISOString() }, createdAt: when })
    .where(eq(tables.spokenTakes.id, attemptId));

  return { attemptId, userId: user.id, when };
}

/** Fails the next read of a run's recorded answers that comes after this one was saved. */
function failAnswersReadOnceCounted(attemptId: string) {
  beforeNextStatement(/^select .* from "attempts" as "d0" .*"answer" #> .* <> /su, async () => {
    if ((await db.$count(tables.attempts, eq(tables.attempts.id, attemptId))) > 0) {
      throw new Error("Connection lost");
    }

    failAnswersReadOnceCounted(attemptId);
  });
}

describe("held replay takes", () => {
  it("sweep settles a standalone replay from the hour before yesterday's sweep", async () => {
    const { attemptId, userId, when } = await abandonedReplay(24.5);

    await countAbandonedSpokenTakes();

    await expect(db.query.attempts.findFirst({ where: { id: attemptId } })).resolves.toMatchObject({
      answeredAt: when,
      evidence: "replay",
      isCorrect: false,
    });

    await expect(
      db.query.learningEvents.findFirst({ where: { lessonKind: "mistakePractice", userId } }),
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
      db.query.learningEvents.findFirst({
        where: { lessonKind: "mistakePractice", userId: user.id },
      }),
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
    const where = { lessonKind: "mistakePractice", userId } satisfies Filter<"learningEvents">;

    // Interrupt the read after the real attempt transaction commits, without interrupting its write.
    failAnswersReadOnceCounted(attemptId);

    await expect(countAbandonedSpokenTakes()).rejects.toMatchObject({
      cause: { message: "Connection lost" },
    });

    await expect(db.$count(tables.attempts, eq(tables.attempts.id, attemptId))).resolves.toBe(1);
    await expect(db.$count(tables.learningEvents, matching.learningEvents(where))).resolves.toBe(0);

    await expect(disputeSpokenTake({ takeId: attemptId })).resolves.toMatchObject({
      status: "counted",
    });

    await Promise.all([countAbandonedSpokenTakes(), countAbandonedSpokenTakes()]);

    await expect(db.$count(tables.attempts, eq(tables.attempts.id, attemptId))).resolves.toBe(1);

    await expect(db.query.learningEvents.findMany({ where })).resolves.toMatchObject([
      { incorrectAnswers: 1 },
    ]);

    await expect(db.$count(tables.spokenTakes, eq(tables.spokenTakes.id, attemptId))).resolves.toBe(
      0,
    );
  });
});
