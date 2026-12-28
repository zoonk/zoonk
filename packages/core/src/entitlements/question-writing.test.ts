import { db } from "@zoonk/db";
import { goalFixture } from "@zoonk/testing/fixtures/goals";
import { describe, expect, it } from "vitest";
import { signInLearner } from "../_test-utils/sign-in-learner";
import { QUESTION_COST_MICROS } from "./limits";
import { claimQuestionWriting, returnQuestionWritingUse } from "./question-writing";

describe(claimQuestionWriting, () => {
  it("pays once for a run whose step repeats, and again for the next run after one that failed", async () => {
    const user = await signInLearner();
    const goal = await goalFixture({ userId: user.id });
    const claim = (runId: string) => claimQuestionWriting({ goalId: goal.id, questions: 4, runId });

    const [first, repeated] = await Promise.all([claim("first"), claim("first")]);

    if (!first) {
      throw new Error("Expected the claim");
    }

    expect(repeated).toStrictEqual(first);

    await returnQuestionWritingUse(first);
    await claim("second");
    await returnQuestionWritingUse(first);

    await expect(
      db.query.usageRecords.findMany({
        columns: { costMicros: true, releasedAt: true },
        orderBy: { createdAt: "asc" },
        where: { userId: user.id },
      }),
    ).resolves.toStrictEqual([
      { costMicros: 4 * QUESTION_COST_MICROS, releasedAt: expect.any(Date) },
      { costMicros: 4 * QUESTION_COST_MICROS, releasedAt: null },
    ]);
  });
});
