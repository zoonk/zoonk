import { assessPronunciation } from "@zoonk/ai/tasks/language/assess-pronunciation";
import { transcribeSpeech } from "@zoonk/ai/tasks/language/transcribe-speech";
import { type Filter, db, eq, foundRow, matching, tables } from "@zoonk/db";
import { pronunciationReviewFixture } from "@zoonk/testing/fixtures/pronunciation-reviews";
import { MS_PER_DAY } from "@zoonk/utils/date";
import { assert, describe, expect, it, vi } from "vitest";
import { mockSession } from "../_test-utils/mock-session";
import { answerPronunciationReview } from "../language/pronunciation/answer-pronunciation-review";
import { finishPronunciationRound } from "../language/pronunciation/finish-pronunciation-round";
import {
  AUDIO,
  TIME_ZONE,
  dropNextHeldTake,
  learnerWithReview,
  sayReview,
} from "./_test-utils/spoken-takes";
import { countHeldTakes } from "./_utils/count-held-takes";
import { disputeSpokenTake } from "./dispute-spoken-take";
import { SPOKEN_TAKE_RETENTION_DAYS } from "./spoken-take-contract";
import { deleteExpiredSpokenTakes } from "./spoken-take-sweeps";

function submitReview({
  attemptId,
  goalId,
  reviewId,
  roundId,
}: {
  attemptId: string;
  goalId: string;
  reviewId: string;
  roundId: string;
}) {
  return answerPronunciationReview({
    audio: AUDIO,
    fields: { attemptId, durationMs: 900, goalId, roundId, timeZone: TIME_ZONE },
    reviewId,
  });
}

describe("held pronunciation review takes", () => {
  it("saves the zone when the learner speaks and leaves a later trip alone when the take counts", async () => {
    const { goal, review, user } = await learnerWithReview();
    const where = { id: goal.id } satisfies Filter<"goals">;

    const saved = () =>
      db.query.goals.findFirst({ columns: { timezone: true }, where }).then(foundRow);

    await db.update(tables.goals).set({ timezone: "UTC" }).where(matching.goals(where));

    const take = await sayReview({
      goalId: goal.id,
      heard: "hent",
      reviewId: review.id,
      roundId: crypto.randomUUID(),
    });

    await expect(saved()).resolves.toMatchObject({ timezone: TIME_ZONE });

    await db.update(tables.goals).set({ timezone: "Europe/London" }).where(matching.goals(where));
    const held = { userId: user.id, where: { id: take.attemptId } };

    await expect(countHeldTakes(held)).resolves.toBe(1);
    await expect(saved()).resolves.toMatchObject({ timezone: "Europe/London" });
  });

  it("credits only the last take of a word but keeps both recordings' practice time", async () => {
    const { goal, review, user, word } = await learnerWithReview();
    const roundId = crypto.randomUUID();
    const round = { goalId: goal.id, reviewId: review.id, roundId };
    const input = { goalId: goal.id, timeZone: TIME_ZONE };

    await sayReview({ ...round, heard: "hent" });
    await sayReview({ ...round, heard: word.word });

    const finished = await finishPronunciationRound({ input, roundId });

    expect(finished).toMatchObject({
      result: { brainPower: 2, correct: 1, total: 1 },
      status: "ready",
    });

    await expect(finishPronunciationRound({ input, roundId })).resolves.toStrictEqual(finished);

    const where = { userId: user.id } satisfies Filter<"goals">;

    const [attempts, day, events] = await Promise.all([
      db.$count(tables.attempts, matching.attempts(where)),
      db.query.dailyProgress.findFirst({ where }).then(foundRow),
      db.query.learningEvents.findMany({ where }),
    ]);

    expect(attempts).toBe(2);

    expect(day).toMatchObject({
      brainPowerEarned: 2,
      correctAnswers: 1,
      energyAtEnd: 0.2,
      incorrectAnswers: 0,
    });

    expect(day.timeSpentSeconds).toBeGreaterThanOrEqual(2);

    expect(events).toMatchObject([
      { correctAnswers: 1, energyDelta: 0.2, incorrectAnswers: 0, seconds: day.timeSpentSeconds },
    ]);
  });

  it("a later pronunciation success retains its schedule when an earlier hold is retried", async () => {
    const { goal, review, word } = await learnerWithReview({ stage: 1 });
    const round = { goalId: goal.id, roundId: crypto.randomUUID() };
    const base = { ...round, reviewId: review.id };
    const earlier = { ...base, attemptId: crypto.randomUUID(), heard: "hent" };

    dropNextHeldTake();

    await expect(sayReview(earlier)).rejects.toMatchObject({
      cause: { message: "Connection lost" },
    });

    vi.restoreAllMocks();

    await sayReview({ ...base, heard: word.word });

    const schedule = () =>
      db.query.pronunciationReviews
        .findFirst({
          columns: { dueAt: true, lastReviewedAt: true, stage: true },
          where: { id: review.id },
        })
        .then(foundRow);

    const afterRight = await schedule();

    expect(afterRight.stage).toBe(2);

    await sayReview(earlier);

    const finished = await finishPronunciationRound({
      input: { goalId: goal.id, timeZone: TIME_ZONE },
      roundId: round.roundId,
    });

    assert(finished.status === "ready");

    expect(finished.result).toMatchObject({ correct: 1, total: 1 });

    await expect(schedule()).resolves.toStrictEqual(afterRight);
  });

  it("a different word in the round settles the previous word", async () => {
    const { goal, review, user } = await learnerWithReview();
    const other = await learnerWithReview();
    const next = await pronunciationReviewFixture({ userId: user.id, wordId: other.word.id });
    mockSession(user.id);

    const round = { goalId: goal.id, roundId: crypto.randomUUID() };
    const first = await sayReview({ ...round, heard: "hent", reviewId: review.id });
    await sayReview({ ...round, heard: other.word.word, reviewId: next.id });

    await expect(disputeSpokenTake({ takeId: first.attemptId })).resolves.toMatchObject({
      status: "counted",
    });
  });

  it("a late replay of the original grade cannot count a previously disputed recording", async () => {
    const { goal, review } = await learnerWithReview();

    const take = {
      attemptId: crypto.randomUUID(),
      goalId: goal.id,
      reviewId: review.id,
      roundId: crypto.randomUUID(),
    };

    const first = await sayReview({ ...take, heard: "hent" });

    await expect(disputeSpokenTake({ takeId: first.attemptId })).resolves.toMatchObject({
      status: "disputed",
    });

    await db
      .update(tables.spokenTakes)
      .set({ disputedAt: new Date(Date.now() - (SPOKEN_TAKE_RETENTION_DAYS + 1) * MS_PER_DAY) })
      .where(eq(tables.spokenTakes.id, first.attemptId));

    await deleteExpiredSpokenTakes();

    await expect(
      db.$count(tables.spokenTakes, eq(tables.spokenTakes.id, first.attemptId)),
    ).resolves.toBe(0);

    const replay = await submitReview(take);

    const finished = await finishPronunciationRound({
      input: { goalId: goal.id, timeZone: TIME_ZONE },
      roundId: take.roundId,
    });

    await expect(db.$count(tables.attempts, eq(tables.attempts.id, first.attemptId))).resolves.toBe(
      0,
    );

    expect(finished).toStrictEqual({ status: "invalid" });

    expect(replay).toStrictEqual({ status: "notFound" });

    const saved = await db.query.modelGrades.findFirst({ where: { id: first.attemptId } });

    expect(saved?.result).toStrictEqual({ status: "disputed" });
  });

  it("a later answer cannot count outside a finished round's saved totals", async () => {
    const { goal, review, user, word } = await learnerWithReview();
    const roundId = crypto.randomUUID();
    const round = { goalId: goal.id, reviewId: review.id, roundId };
    const first = { ...round, attemptId: crypto.randomUUID() };
    const right = await sayReview({ ...first, heard: word.word });

    const finish = () =>
      finishPronunciationRound({ input: { goalId: goal.id, timeZone: TIME_ZONE }, roundId });

    const finished = await finish();

    expect(finished).toMatchObject({ result: { correct: 1, total: 1 }, status: "ready" });

    const { mock } = vi.mocked(assessPronunciation);

    const callsBeforeLateAnswer = mock.calls.length;

    await expect(sayReview({ ...round, heard: "hent" })).rejects.toThrow("notFound");

    const retry = await submitReview(first);

    await expect(finish()).resolves.toStrictEqual(finished);
    await expect(db.$count(tables.attempts, eq(tables.attempts.userId, user.id))).resolves.toBe(1);

    await expect(
      db.$count(tables.spokenTakes, eq(tables.spokenTakes.roundId, roundId)),
    ).resolves.toBe(0);

    expect(retry).toStrictEqual({ grade: right, status: "graded" });
    expect(mock.calls).toHaveLength(callsBeforeLateAnswer);
  });

  it.each(["correct", "wrong"])(
    "refuses a %s recording still being graded when its round finishes",
    async (verdict) => {
      const { goal, review, user, word } = await learnerWithReview();
      const roundId = crypto.randomUUID();
      const round = { goalId: goal.id, reviewId: review.id, roundId };
      await sayReview({ ...round, heard: word.word });

      const grading = Promise.withResolvers<null>();
      const resume = Promise.withResolvers<null>();
      const transcribe = vi.mocked(transcribeSpeech);

      const waitToHear: typeof transcribeSpeech = async (input) => {
        grading.resolve(null);
        await resume.promise;

        const hear = transcribe.getMockImplementation();
        assert(hear);
        return hear(input);
      };

      transcribe.mockImplementationOnce(waitToHear).mockImplementationOnce(waitToHear);

      const pending = sayReview({ ...round, heard: verdict === "correct" ? word.word : "hent" });
      await grading.promise;

      const finished = await finishPronunciationRound({
        input: { goalId: goal.id, timeZone: TIME_ZONE },
        roundId,
      }).finally(() => resume.resolve(null));

      await expect(pending).rejects.toThrow("notFound");

      expect(finished).toMatchObject({ result: { correct: 1, total: 1 }, status: "ready" });

      await expect(db.$count(tables.attempts, eq(tables.attempts.userId, user.id))).resolves.toBe(
        1,
      );

      await expect(
        db.$count(tables.spokenTakes, eq(tables.spokenTakes.roundId, roundId)),
      ).resolves.toBe(0);
    },
  );
});
