import { type Goal, db, eq, foundRow, tables } from "@zoonk/db";
import { onboardingDraftFixture } from "@zoonk/testing/fixtures/onboarding-drafts";
import { userFixture } from "@zoonk/testing/fixtures/users";
import { type LanguageFocus } from "@zoonk/utils/language-focus";
import { describe, expect, it } from "vitest";
import { mockSession } from "../../_test-utils/mock-session";
import { type GoalDraft } from "../../goals/goal-contract";
import { updatePathGoal } from "../../goals/update-path-goal";
import { saveAnswerInputs } from "./_utils/save-onboarding-answer";
import { createPathOnboardingGoals } from "./create-onboarding-goals";
import { revisePathOnboardingDraft } from "./revise-onboarding-draft";

const TITLE = "Speak Spanish";
const SCHEDULE = { dailyMinutes: 15, studyDays: null, studyTime: null, studyTimeNote: null };

function spanishDraft(details: GoalDraft["details"] = {}): GoalDraft {
  return {
    details,
    kind: "language",
    language: "en",
    prompt: TITLE,
    targetLanguage: "es",
    title: TITLE,
  };
}

async function cardFixture({
  details,
  languageFocus,
  userId,
}: {
  details?: GoalDraft["details"];
  languageFocus?: LanguageFocus;
  userId: string;
}) {
  return onboardingDraftFixture({
    prompt: TITLE,
    understanding: {
      goals: [{ draft: spanishDraft(details), examDates: [], languageFocus }],
      schedule: SCHEDULE,
      status: "goals",
    },
    userId,
  });
}

async function confirmCard(cardId: string, details: GoalDraft["details"] = {}): Promise<Goal> {
  const created = await createPathOnboardingGoals({
    goals: [spanishDraft({ ...details, onboardingId: cardId })],
    timeZone: "UTC",
  });

  const id = created.status === "created" ? created.goals[0]?.id : undefined;
  return db.query.goals.findFirst({ where: { id: foundRow(id) } }).then(foundRow);
}

async function answerReason(goalId: string, reason: "talk" | "travel" | "certificate") {
  const goal = foundRow(await db.query.goals.findFirst({ where: { id: goalId } }));
  await saveAnswerInputs({ goal, input: { question: "reason", reason } });

  return db.query.goals
    .findFirst({ where: { id: goalId } })
    .then(foundRow)
    .then((saved) => saved.details);
}

async function startUser() {
  const user = await userFixture();
  mockSession(user.id);
  return user;
}

describe("a language goal's focus from onboarding", () => {
  it("starts the goal with the card's focus, never one the client sends on create or update", async () => {
    const user = await startUser();
    const card = await cardFixture({ languageFocus: "conversation", userId: user.id });
    const fromCard = await confirmCard(card.id, { languageFocus: "balanced" });

    expect(fromCard.details).toMatchObject({ languageFocus: "conversation" });

    const plain = await cardFixture({ userId: user.id });
    const forged = await confirmCard(plain.id, { languageFocus: "conversation" });

    expect(forged.details).not.toHaveProperty("languageFocus");

    await updatePathGoal({
      goalId: forged.id,
      input: { details: { languageFocus: "conversation" } },
    });

    await updatePathGoal({
      goalId: fromCard.id,
      input: { details: { languageFocus: "balanced" } },
    });

    const [kept, still] = await Promise.all([
      db.query.goals.findFirst({ where: { id: fromCard.id } }).then(foundRow),
      db.query.goals.findFirst({ where: { id: forged.id } }).then(foundRow),
    ]);

    expect(kept.details).toMatchObject({ languageFocus: "conversation" });
    expect(still.details).not.toHaveProperty("languageFocus");
  });

  it("lets the learner correct the focus on the card, and the goal starts with their pick", async () => {
    const user = await startUser();
    const card = await cardFixture({ languageFocus: "balanced", userId: user.id });

    const revised = await revisePathOnboardingDraft({
      draftId: card.id,
      edit: { field: "languageFocus", goal: 0, value: "conversation" },
    });

    expect(revised).toMatchObject({
      draft: { understanding: { goals: [{ languageFocus: "conversation" }] } },
      status: "revised",
    });

    const goal = await confirmCard(card.id);

    expect(goal.details).toMatchObject({ languageFocus: "conversation" });
  });

  it("drops the focus when the card's reason becomes a certificate, and refuses an edit to it", async () => {
    const user = await startUser();
    const card = await cardFixture({ languageFocus: "conversation", userId: user.id });

    await expect(
      revisePathOnboardingDraft({
        draftId: card.id,
        edit: { field: "reason", goal: 0, value: "Pass the DELE B2" },
      }),
    ).resolves.toMatchObject({
      draft: {
        understanding: {
          goals: [expect.not.objectContaining({ languageFocus: expect.anything() })],
        },
      },
      status: "revised",
    });

    await expect(
      revisePathOnboardingDraft({
        draftId: card.id,
        edit: { field: "languageFocus", goal: 0, value: "conversation" },
      }),
    ).resolves.toStrictEqual({ status: "invalid" });
  });

  it("takes talking as the reason as a conversation focus, and recomputes it on a new answer", async () => {
    const user = await startUser();
    const card = await cardFixture({ userId: user.id });
    const goal = await confirmCard(card.id);

    await expect(answerReason(goal.id, "talk")).resolves.toMatchObject({
      languageFocus: "conversation",
      reason: "talk",
    });

    await expect(answerReason(goal.id, "travel")).resolves.toMatchObject({
      languageFocus: "balanced",
      reason: "travel",
    });
  });

  it("keeps the card's conversation focus whatever reason follows", async () => {
    const user = await startUser();
    const card = await cardFixture({ languageFocus: "conversation", userId: user.id });
    const goal = await confirmCard(card.id);

    await expect(answerReason(goal.id, "travel")).resolves.toMatchObject({
      languageFocus: "conversation",
    });
  });

  it("leaves the focus alone once the plan is revealed, where only a plan change sets it", async () => {
    const user = await startUser();
    const card = await cardFixture({ userId: user.id });
    const goal = await confirmCard(card.id);

    await db
      .update(tables.goals)
      .set({ planRevealedAt: new Date() })
      .where(eq(tables.goals.id, goal.id));

    await expect(answerReason(goal.id, "talk")).resolves.not.toHaveProperty("languageFocus");
  });
});
