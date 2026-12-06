import { prisma } from "@zoonk/db";
import { pronunciationReviewFixture } from "@zoonk/testing/fixtures/pronunciation-reviews";
import { assert, describe, expect, it, vi } from "vitest";
import { mockSession } from "../_test-utils/mock-session";
import { finishPronunciationRound } from "../language/pronunciation/finish-pronunciation-round";
import {
  TIME_ZONE,
  dropNextHeldTake,
  learnerWithReview,
  sayReview,
} from "./_test-utils/spoken-takes";
import { disputeSpokenTake } from "./dispute-spoken-take";

describe("held pronunciation review takes", () => {
  it("a later pronunciation success retains its schedule when an earlier hold is retried", async () => {
    const { goal, review, word } = await learnerWithReview({ stage: 1 });
    const round = { goalId: goal.id, roundId: crypto.randomUUID() };
    const base = { ...round, reviewId: review.id };
    const earlier = { ...base, attemptId: crypto.randomUUID(), heard: "hent" };

    dropNextHeldTake();

    await expect(sayReview(earlier)).rejects.toThrow("Connection lost");

    vi.restoreAllMocks();

    await sayReview({ ...base, heard: word.word });

    const schedule = () =>
      prisma.pronunciationReview.findUniqueOrThrow({
        select: { dueAt: true, lastReviewedAt: true, stage: true },
        where: { id: review.id },
      });

    const afterRight = await schedule();

    expect(afterRight.stage).toBe(2);

    await sayReview(earlier);

    const finished = await finishPronunciationRound({
      input: { goalId: goal.id, timeZone: TIME_ZONE },
      roundId: round.roundId,
    });

    assert(finished.status === "ready");

    expect(finished.result).toMatchObject({ correct: 1, total: 2 });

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
});
