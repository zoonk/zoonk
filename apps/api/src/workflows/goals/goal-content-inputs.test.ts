import { loadGoalCurriculumInputs } from "@zoonk/core/library/curriculum/goal-curriculum-inputs";
import { db, foundRow } from "@zoonk/db";
import { goalFixture } from "@zoonk/testing/fixtures/goals";
import { userFixture } from "@zoonk/testing/fixtures/users";
import { describe, expect, it } from "vitest";
import { sleep } from "workflow";
import { saveAnswerInputs } from "../../../../../packages/core/src/view-models/onboarding/_utils/save-onboarding-answer";
import { waitForGraphInputs } from "./goal-content-inputs";

describe(waitForGraphInputs, () => {
  it.each(["language", "learn"] as const)(
    "starts a shared %s graph while personal questions are unanswered",
    async (kind) => {
      const user = await userFixture();

      const goal = await goalFixture({
        details: {
          answered: [],
          onboardingId: crypto.randomUUID(),
          ...(kind === "learn" && { level: "basic", purpose: "work" }),
        },
        kind,
        targetLanguage: kind === "language" ? "it" : null,
        userId: user.id,
      });

      const initial = await loadGoalCurriculumInputs(goal.id);

      if (!initial) {
        throw new Error("Expected curriculum inputs");
      }

      await expect(
        waitForGraphInputs({
          initial,
          scope: {
            generalGoal: "Accounting",
            language: "en",
            ownerId: null,
            targetLanguage: null,
            teamId: null,
          },
        }),
      ).resolves.toStrictEqual(initial);

      expect(sleep).not.toHaveBeenCalled();
    },
  );

  it("owes a rebuild for a late answer after the gate timed out", async () => {
    const user = await userFixture();

    const goal = await goalFixture({
      details: { answered: [], onboardingId: crypto.randomUUID() },
      planRevealedAt: null,
      userId: user.id,
    });

    const initial = await loadGoalCurriculumInputs(goal.id);

    if (!initial) {
      throw new Error("Expected curriculum inputs");
    }

    await waitForGraphInputs({
      initial,
      scope: {
        generalGoal: "Accounting",
        language: "en",
        ownerId: null,
        targetLanguage: null,
        teamId: null,
      },
    });

    expect(sleep).toHaveBeenCalledTimes(9);

    const saved = foundRow(await db.query.goals.findFirst({ where: { id: goal.id } }));
    await saveAnswerInputs({ goal: saved, input: { level: "advanced", question: "level" } });

    await expect(
      db.query.followUps.findMany({ where: { userId: user.id } }),
    ).resolves.toMatchObject([{ input: { goalId: goal.id }, kind: "rebuildGoalCurriculum" }]);
  });
});
