import { db, eq, foundRow, matching, tables } from "@zoonk/db";
import { goalFixture, planFixture } from "@zoonk/testing/fixtures/goals";
import { learningProfileFixture } from "@zoonk/testing/fixtures/learning-profiles";
import { onboardingDraftFixture } from "@zoonk/testing/fixtures/onboarding-drafts";
import { examBlueprintFixture } from "@zoonk/testing/fixtures/sources";
import { userFixture } from "@zoonk/testing/fixtures/users";
import { describe, expect, it } from "vitest";
import { mockSession } from "../../_test-utils/mock-session";
import { signInLearner } from "../../_test-utils/sign-in-learner";
import { resolveNewGoalCountry } from "../../goals/_utils/goal-content-country";
import { type GoalDraft } from "../../goals/goal-contract";
import { updatePathGoal } from "../../goals/update-path-goal";
import { saveAnswerInputs } from "./_utils/save-onboarding-answer";
import { getPathOnboarding } from "./get-onboarding";

async function moveExamToAustralia({
  details,
  ...exam
}: {
  details?: Record<string, unknown>;
  examBlueprintId?: string;
  examId?: string;
}) {
  const user = await userFixture();

  const goal = await goalFixture({
    contentCountry: "CA",
    details: { answered: ["contentCountry"], countryDependent: true, ...details },
    kind: "exam",
    planRevealedAt: null,
    userId: user.id,
    ...exam,
  });

  await saveAnswerInputs({ goal, input: { country: "AU", question: "contentCountry" } });

  const [moved, owed] = await Promise.all([
    db.query.goals.findFirst({ where: { id: goal.id } }).then(foundRow),
    db.$count(tables.followUps, matching.followUps({ key: goal.id, kind: "researchGoal" })),
  ]);

  return { moved, owed };
}

describe("content country question", () => {
  it("refuses skipping an exam's country, which says which exam it is", async () => {
    const user = await signInLearner();

    const goal = await goalFixture({
      details: { answered: [], countryDependent: true },
      kind: "exam",
      planRevealedAt: null,
      userId: user.id,
    });

    await expect(
      saveAnswerInputs({ goal, input: { country: null, question: "contentCountry" } }),
    ).resolves.toMatchObject({ status: "invalid" });
  });

  it("restores only the learner's latest explicit country", async () => {
    const user = await signInLearner();

    const goal = await goalFixture({
      details: { answered: [], countryDependent: true },
      kind: "learn",
      language: "en",
      planRevealedAt: null,
      userId: user.id,
    });

    const answer = async (country: string | null) => {
      await saveAnswerInputs({ goal, input: { country, question: "contentCountry" } });
      return getPathOnboarding({ goalId: goal.id });
    };

    await expect(answer("PT")).resolves.toMatchObject({
      onboarding: { contentCountry: { picked: { code: "PT", name: "Portugal" } } },
    });

    await expect(answer("US")).resolves.toMatchObject({
      onboarding: { contentCountry: { picked: { code: "US" } } },
    });

    await expect(answer(null)).resolves.toMatchObject({
      onboarding: { contentCountry: { picked: null } },
    });
  });

  it("saves the first answer without changing home country or owing a second build", async () => {
    const user = await userFixture();
    await learningProfileFixture({ homeCountry: "DE", userId: user.id });

    const current = await goalFixture({
      details: { answered: [], countryDependent: true },
      planRevealedAt: null,
      userId: user.id,
    });

    await planFixture({ goalId: current.id });

    await expect(
      saveAnswerInputs({ goal: current, input: { country: "PT", question: "contentCountry" } }),
    ).resolves.toMatchObject({ status: "saved" });

    await expect(
      db.query.goals.findFirst({ where: { id: current.id } }).then(foundRow),
    ).resolves.toMatchObject({ contentCountry: "PT" });

    await expect(
      db.query.userLearningProfiles.findFirst({ where: { userId: user.id } }).then(foundRow),
    ).resolves.toMatchObject({ homeCountry: "DE" });

    await expect(
      db.$count(
        tables.followUps,
        matching.followUps({ key: current.id, kind: "rebuildGoalCurriculum" }),
      ),
    ).resolves.toBe(0);
  });

  it("owes the initial build when a country answer arrives after the run stopped waiting", async () => {
    const user = await userFixture();

    const current = await goalFixture({
      curriculumQuestions: ["contentCountry"],
      details: { answered: [], countryDependent: true },
      userId: user.id,
    });

    await planFixture({ buildFailedAt: new Date(), goalId: current.id });

    await expect(
      saveAnswerInputs({ goal: current, input: { country: "PT", question: "contentCountry" } }),
    ).resolves.toMatchObject({ status: "saved" });

    await expect(
      db.query.followUps.findMany({ where: { key: current.id, kind: "rebuildGoalCurriculum" } }),
    ).resolves.toMatchObject([{ input: { goalId: current.id }, revision: 0 }]);
  });

  it("owes the exam's research once, when its country answer lets it start", async () => {
    const user = await userFixture();

    const unplaced = { answered: [], countryDependent: true };

    const [exam, learn] = await Promise.all([
      goalFixture({ details: unplaced, kind: "exam", planRevealedAt: null, userId: user.id }),
      goalFixture({ details: unplaced, kind: "learn", planRevealedAt: null, userId: user.id }),
    ]);

    const answer = (current: typeof exam, country: string) =>
      saveAnswerInputs({ goal: current, input: { country, question: "contentCountry" } });

    await answer(exam, "CA");
    await answer(exam, "CA");
    await answer(exam, "US");
    await answer(learn, "PT");

    await expect(
      db.query.followUps.findMany({
        columns: { input: true, revision: true },
        where: { kind: "researchGoal", userId: user.id },
      }),
    ).resolves.toStrictEqual([{ input: { goalId: exam.id }, revision: 1 }]);
  });

  it("lets go of another country's exam and owes research for the new one when the country changes", async () => {
    const user = await userFixture();

    const exam = await goalFixture({
      details: { answered: [], countryDependent: true },
      kind: "exam",
      planRevealedAt: null,
      userId: user.id,
    });

    const answer = (country: string) =>
      saveAnswerInputs({ goal: exam, input: { country, question: "contentCountry" } });

    const research = () =>
      db.query.followUps.findMany({
        columns: { revision: true },
        where: { key: exam.id, kind: "researchGoal" },
      });

    await answer("CA");
    const canadian = await examBlueprintFixture({ country: "CA" });

    await db
      .update(tables.goals)
      .set({ examBlueprintId: canadian.id })
      .where(eq(tables.goals.id, exam.id));

    await answer("CA");

    await expect(research()).resolves.toStrictEqual([{ revision: 0 }]);

    await answer("AU");
    await answer("AU");

    await expect(
      db.query.goals.findFirst({ where: { id: exam.id } }).then(foundRow),
    ).resolves.toMatchObject({ contentCountry: "AU", examBlueprintId: null });

    await expect(research()).resolves.toStrictEqual([{ revision: 1 }]);
  });

  it.each([
    { asks: "which of its jobs", examTarget: null, research: 1 },
    { asks: "the learner's own job", examTarget: "position", research: 0 },
  ])(
    "lets go of another country's exam while it still asks $asks",
    async ({ examTarget, research }) => {
      const { examId } = await examBlueprintFixture({ country: "CA", role: "Auditor" });
      await examBlueprintFixture({ examId, role: "Clerk" });
      const { moved, owed } = await moveExamToAustralia({ details: { examTarget }, examId });

      expect(moved).toMatchObject({ contentCountry: "AU", examId: null });
      expect(owed).toBe(research);
    },
  );

  it("keeps an exam that fits any country when the country changes", async () => {
    const { id } = await examBlueprintFixture({ country: "ZZ" });
    const { moved, owed } = await moveExamToAustralia({ examBlueprintId: id });

    expect(moved).toMatchObject({ contentCountry: "AU", examBlueprintId: id });
    expect(owed).toBe(0);
  });

  it("owes one rebuild when another tab or the goal's settings change the country the first build read", async () => {
    const user = await userFixture();

    const current = await goalFixture({
      curriculumQuestions: ["purpose", "level"],
      details: { answered: [], countryDependent: true },
      planRevealedAt: null,
      userId: user.id,
    });

    await planFixture({ goalId: current.id });

    const answer = (country: string) =>
      saveAnswerInputs({ goal: current, input: { country, question: "contentCountry" } });

    await answer("PT");
    await answer("PT");

    await expect(
      db.$count(
        tables.followUps,
        matching.followUps({ key: current.id, kind: "rebuildGoalCurriculum" }),
      ),
    ).resolves.toBe(0);

    await answer("DE");
    await answer("DE");

    await expect(
      db.query.followUps.findMany({ where: { key: current.id, kind: "rebuildGoalCurriculum" } }),
    ).resolves.toMatchObject([{ input: { goalId: current.id }, revision: 0 }]);

    mockSession(user.id);
    await updatePathGoal({ goalId: current.id, input: { contentCountry: "ES" } });

    await expect(
      db.query.goals.findFirst({ where: { id: current.id } }).then(foundRow),
    ).resolves.toMatchObject({ contentCountry: "ES", planRevealedAt: null });

    await expect(
      db.query.followUps.findMany({ where: { key: current.id, kind: "rebuildGoalCurriculum" } }),
    ).resolves.toMatchObject([{ input: { goalId: current.id }, revision: 1 }]);
  });

  it.each(["home", "picked"])(
    "preserves the reviewed %s source when the request omits its country code",
    async (source) => {
      const user = await userFixture();
      await learningProfileFixture({ homeCountry: "PT", userId: user.id });
      const title = "Personal finance";

      const card = await onboardingDraftFixture({
        understanding: {
          goals: [
            {
              contentCountry: { code: "PT", source },
              countryDependent: true,
              draft: { contentCountry: "PT", kind: "learn", title },
            },
          ],
          status: "goals",
        },
        userId: user.id,
      });

      const draft: GoalDraft = {
        details: { onboardingId: card.id },
        kind: "learn",
        language: "pt",
        prompt: title,
        title,
      };

      await expect(
        db.transaction((tx) => resolveNewGoalCountry({ draft, tx, userId: user.id })),
      ).resolves.toMatchObject({ contentCountry: "PT", countryDependent: true, source });
    },
  );

  it("resolves the reading before home country and keeps the decision server-owned", async () => {
    const user = await userFixture();
    await learningProfileFixture({ homeCountry: "PT", userId: user.id });
    const title = "Personal finance";

    const card = await onboardingDraftFixture({
      understanding: {
        goals: [{ countryDependent: true, draft: { contentCountry: "DE", kind: "learn", title } }],
        status: "goals",
      },
      userId: user.id,
    });

    const draft: GoalDraft = {
      details: { countryDependent: false, onboardingId: card.id },
      kind: "learn",
      language: "pt",
      prompt: title,
      title,
    };

    const resolve = () =>
      db.transaction((tx) => resolveNewGoalCountry({ draft, tx, userId: user.id }));

    await expect(resolve()).resolves.toMatchObject({
      contentCountry: "DE",
      countryDependent: true,
    });

    await db
      .update(tables.onboardingDrafts)
      .set({
        understanding: {
          goals: [{ countryDependent: true, draft: { kind: "learn", title } }],
          status: "goals",
        },
      })
      .where(eq(tables.onboardingDrafts.id, card.id));

    await expect(resolve()).resolves.toMatchObject({
      contentCountry: "PT",
      countryDependent: true,
      source: "home",
    });

    await db
      .update(tables.userLearningProfiles)
      .set({ homeCountry: null })
      .where(eq(tables.userLearningProfiles.userId, user.id));

    await expect(resolve()).resolves.toMatchObject({
      contentCountry: null,
      countryDependent: true,
    });
  });

  it("never promotes the home country to an exam's: only the reading's or the learner's pick", async () => {
    const user = await userFixture();
    await learningProfileFixture({ homeCountry: "PT", userId: user.id });
    const title = "Get a private pilot licence";

    const card = await onboardingDraftFixture({
      understanding: {
        goals: [{ countryDependent: true, draft: { kind: "exam", title } }],
        status: "goals",
      },
      userId: user.id,
    });

    const draft: GoalDraft = {
      details: { onboardingId: card.id },
      kind: "exam",
      language: "en",
      prompt: title,
      title,
    };

    const resolve = (input: GoalDraft) =>
      db.transaction((tx) => resolveNewGoalCountry({ draft: input, tx, userId: user.id }));

    await expect(resolve(draft)).resolves.toStrictEqual({
      contentCountry: null,
      countryDependent: true,
      source: "default",
    });

    await expect(resolve({ ...draft, contentCountry: "CA" })).resolves.toStrictEqual({
      contentCountry: "CA",
      countryDependent: true,
      source: "picked",
    });

    await db
      .update(tables.onboardingDrafts)
      .set({
        understanding: {
          goals: [
            {
              contentCountry: { code: "CA", source: "said" },
              countryDependent: true,
              draft: { contentCountry: "CA", kind: "exam", title },
            },
          ],
          status: "goals",
        },
      })
      .where(eq(tables.onboardingDrafts.id, card.id));

    await expect(resolve(draft)).resolves.toStrictEqual({
      contentCountry: "CA",
      countryDependent: true,
      source: "said",
    });
  });
});
