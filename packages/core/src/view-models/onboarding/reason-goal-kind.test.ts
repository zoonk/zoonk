import { db, foundRow } from "@zoonk/db";
import { goalFixture } from "@zoonk/testing/fixtures/goals";
import { describe, expect, it } from "vitest";
import { signInLearner } from "../../_test-utils/sign-in-learner";
import { saveAnswerInputs } from "./_utils/save-onboarding-answer";

describe("language-only reason answers", () => {
  it("refuses a forged reason on an exam goal and preserves its target", async () => {
    const user = await signInLearner();

    const goal = await goalFixture({
      details: { answered: ["target"], examName: "IELTS", examTarget: "score", targetScore: "7.5" },
      kind: "exam",
      userId: user.id,
    });

    const saved = await saveAnswerInputs({ goal, input: { question: "reason", reason: "travel" } });

    const result = foundRow(await db.query.goals.findFirst({ where: { id: goal.id } }));

    expect(result.details).toStrictEqual(goal.details);
    expect(saved.status).toBe("invalid");
  });
});
