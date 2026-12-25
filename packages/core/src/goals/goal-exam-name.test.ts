import { db, foundRow } from "@zoonk/db";
import { goalFixture } from "@zoonk/testing/fixtures/goals";
import { onboardingDraftFixture } from "@zoonk/testing/fixtures/onboarding-drafts";
import { userFixture } from "@zoonk/testing/fixtures/users";
import { describe, expect, it } from "vitest";
import { mockSession } from "../_test-utils/mock-session";
import { loadGoalCurriculumInputs } from "../library/curriculum/goal-curriculum-inputs";
import { createPathGoals } from "./create-goals";
import { updatePathGoal } from "./update-path-goal";

const SENT_NAME = "Sou o Lucas: 750 no ENEM pra Medicina na UFMG";

async function examIdentity(goalId: string) {
  const inputs = await loadGoalCurriculumInputs(goalId);
  return inputs?.examIdentity;
}

describe("an exam goal's name", () => {
  it("is the name onboarding's reading stored on the card, never the one a request sends", async () => {
    const user = await userFixture();
    const title = "Passar no ENEM";

    const card = await onboardingDraftFixture({
      understanding: {
        goals: [{ draft: { details: { examName: "ENEM" }, kind: "exam", title } }],
        status: "goals",
      },
      userId: user.id,
    });

    mockSession(user.id);

    const created = await createPathGoals({
      goals: [
        {
          details: { examName: SENT_NAME, onboardingId: card.id },
          kind: "exam",
          language: "pt",
          prompt: "quero passar no ENEM",
          title,
        },
        {
          details: { examName: SENT_NAME },
          kind: "exam",
          language: "pt",
          prompt: "quero passar no ENEM",
          title: "Outro exame",
        },
      ],
    });

    if (created.status !== "created" || created.goals.length !== 2) {
      throw new Error("Expected both exam goals to start");
    }

    const [fromCard, sent] = created.goals.map((goal) => goal.id);

    await expect(examIdentity(fromCard ?? "")).resolves.toBe("ENEM");
    await expect(examIdentity(sent ?? "")).resolves.toBeNull();

    const saved = foundRow(await db.query.goals.findFirst({ where: { id: sent ?? "" } }));

    expect(JSON.stringify(saved.details)).not.toContain("Lucas");
  });

  it("is the name of the goal at its own place when two of the card's exams share a title", async () => {
    const user = await userFixture();
    const title = "Pass the language exam";

    const card = await onboardingDraftFixture({
      understanding: {
        goals: [
          { draft: { details: { examName: "DELE B2" }, kind: "exam", title } },
          { draft: { details: { examName: "DELF B2" }, kind: "exam", title } },
        ],
        status: "goals",
      },
      userId: user.id,
    });

    mockSession(user.id);

    const draft = {
      details: { onboardingId: card.id },
      kind: "exam" as const,
      language: "en",
      prompt: "I need DELE and DELF",
      title,
    };

    const created = await createPathGoals({ goals: [draft, draft] });

    if (created.status !== "created" || created.goals.length !== 2) {
      throw new Error("Expected both exam goals to start");
    }

    const names = await Promise.all(created.goals.map((goal) => examIdentity(goal.id)));

    expect(names).toStrictEqual(["DELE B2", "DELF B2"]);
  });

  it("keeps the stored name when an update sends another", async () => {
    const user = await userFixture();

    const goal = await goalFixture({
      details: { examName: "ENEM" },
      kind: "exam",
      userId: user.id,
    });

    mockSession(user.id);

    await expect(
      updatePathGoal({ goalId: goal.id, input: { details: { examName: SENT_NAME } } }),
    ).resolves.toMatchObject({ status: "updated" });

    await expect(examIdentity(goal.id)).resolves.toBe("ENEM");
  });
});
