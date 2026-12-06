import { prisma } from "@zoonk/db";
import { assert, describe, expect, it, vi } from "vitest";
import { finishPronunciationRound } from "../language/pronunciation/finish-pronunciation-round";
import {
  TIME_ZONE,
  dropNextHeldTake,
  learnerWithReview,
  sayReview,
} from "./_test-utils/spoken-takes";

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
});
