import { type Goal, db, eq, foundRow, tables } from "@zoonk/db";
import { userFixture } from "@zoonk/testing/fixtures/users";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { listOwed } from "../_test-utils/follow-ups";
import { mockSession } from "../_test-utils/mock-session";
import { signInLearner } from "../_test-utils/sign-in-learner";
import { listCurrentUserGoalPaths } from "../goals/list-current-user-goals";
import { updatePathGoal } from "../goals/update-path-goal";
import { planLibraryFixture, unplannedGoalFixture } from "./_test-utils/plan-library";
import { changeOwnLevel } from "./change-own-level";
import { createGoalPath } from "./create-goal-plan";

const NOW = new Date("2020-09-28T12:00:00Z");
const TODAY = "2020-09-28";
const TIME_ZONE = "UTC";

type GoalAttrs = Partial<Pick<Goal, "audience" | "audienceChoice" | "subjectIsDiscipline">>;

async function setup(goalAttrs: GoalAttrs = {}) {
  const user = await userFixture();

  const library = await planLibraryFixture({
    rounds: ["Basics"],
    skills: [
      { lessons: 1, round: 0 },
      { lessons: 1, round: 0 },
    ],
  });

  const { goal: created, plan } = await unplannedGoalFixture({
    details: { level: "none" },
    settings: { startDate: TODAY },
    userId: user.id,
  });

  await createGoalPath({ goalId: created.id, graph: library.graph });

  const goal = foundRow(
    await db
      .update(tables.goals)
      .set({ planRevealedAt: NOW, subjectIsDiscipline: true, ...goalAttrs })
      .where(eq(tables.goals.id, created.id))
      .returning(),
  );

  mockSession(user.id);

  return { goal, plan, user };
}

describe("audience changes", () => {
  beforeEach(() => {
    vi.useFakeTimers({ toFake: ["Date"] });
    vi.setSystemTime(NOW);
  });

  afterEach(() => {
    vi.useRealTimers();
    vi.restoreAllMocks();
  });

  it("saves the learner's own choice as an applied change", async () => {
    const { goal } = await setup();

    const chosen = await changeOwnLevel({
      goalId: goal.id,
      input: { audience: "practitioner", timeZone: TIME_ZONE },
    });

    expect(chosen).toMatchObject({
      ownLevel: {
        audienceChange: {
          effect: { audience: { after: "practitioner", before: "general" } },
          source: "ownLevel",
          status: "applied",
        },
        direction: "same",
        level: "none",
      },
      status: "ready",
    });
  });

  it("names the mission the choice finished, as any change to their plan does", async () => {
    const { goal } = await setup();

    await db
      .insert(tables.onboardingMissions)
      .values({
        done: ["askBuddy", "explain", "mindMap", "saveLesson", "upload"],
        userId: goal.userId,
      });

    await expect(
      changeOwnLevel({ goalId: goal.id, input: { audience: "practitioner", timeZone: TIME_ZONE } }),
    ).resolves.toMatchObject({ onboardingMissions: { finished: ["studyTools"] } });
  });

  it.each([
    { kind: "language", targetLanguage: "es" },
    { kind: "exam" },
    { details: { courseStart: { chapterId: null } }, kind: "learn" },
  ] as const)("hides and refuses an audience change for an unsupported goal (%j)", async (data) => {
    const { goal, user } = await setup();
    await db.update(tables.goals).set(data).where(eq(tables.goals.id, goal.id));

    await expect(listCurrentUserGoalPaths()).resolves.toMatchObject({
      goals: [{ audience: null }],
    });

    await expect(
      changeOwnLevel({ goalId: goal.id, input: { audience: "practitioner", timeZone: TIME_ZONE } }),
    ).resolves.toMatchObject({ status: "notFound" });

    await expect(
      db.query.goals.findFirst({ where: { id: goal.id } }).then(foundRow),
    ).resolves.toMatchObject({ audienceChoice: null });

    await expect(listOwed(user.id)).resolves.not.toContainEqual(
      expect.objectContaining({ kind: "rebuildGoalCurriculum" }),
    );
  });

  it.each([true, false])(
    "reverting a pending switch keeps only the separately owed country work (%s)",
    async (changeCountry) => {
      const { goal, user } = await setup();
      const input = { timeZone: TIME_ZONE };

      await expect(listCurrentUserGoalPaths()).resolves.toMatchObject({
        goals: [{ audience: { built: "general", choice: null } }],
      });

      await changeOwnLevel({ goalId: goal.id, input: { ...input, audience: "practitioner" } });

      if (changeCountry) {
        await updatePathGoal({ goalId: goal.id, input: { contentCountry: "PT" } });
      }

      await expect(listOwed(user.id)).resolves.toContainEqual(
        expect.objectContaining({
          input: {
            audience: "practitioner",
            goalId: goal.id,
            ...(changeCountry && { otherChanges: true }),
          },
          kind: "rebuildGoalCurriculum",
        }),
      );

      await changeOwnLevel({ goalId: goal.id, input: { ...input, audience: "general" } });

      const owed = await listOwed(user.id);
      const rebuilds = owed.filter(({ kind }) => kind === "rebuildGoalCurriculum");

      expect(rebuilds.map((task) => task.input)).toStrictEqual(
        changeCountry ? [{ goalId: goal.id }] : [],
      );
    },
  );

  it("changes only the learner's own goals", async () => {
    const { goal } = await setup();
    const input = { audience: "practitioner", timeZone: TIME_ZONE } as const;

    await signInLearner();

    await expect(changeOwnLevel({ goalId: goal.id, input })).resolves.toStrictEqual({
      status: "notFound",
    });

    mockSession(null);

    await expect(changeOwnLevel({ goalId: goal.id, input })).resolves.toStrictEqual({
      status: "unauthorized",
    });
  });

  it("choosing the audience the lessons are already written for only records the choice", async () => {
    const { goal, user } = await setup();

    const chosen = await changeOwnLevel({
      goalId: goal.id,
      input: { audience: "general", timeZone: TIME_ZONE },
    });

    expect(chosen).toMatchObject({ ownLevel: { audienceChange: null }, status: "ready" });

    const saved = foundRow(await db.query.goals.findFirst({ where: { id: goal.id } }));

    expect(saved.audienceChoice).toBe("general");

    await expect(listOwed(user.id)).resolves.not.toContainEqual(
      expect.objectContaining({ kind: "rebuildGoalCurriculum" }),
    );
  });

  it("hides the audience choice on a non-discipline subject", async () => {
    const { goal } = await setup({ subjectIsDiscipline: false });

    await expect(listCurrentUserGoalPaths()).resolves.toMatchObject({
      goals: [{ audience: null }],
    });

    await expect(
      changeOwnLevel({ goalId: goal.id, input: { audience: "practitioner", timeZone: TIME_ZONE } }),
    ).resolves.toMatchObject({ status: "notFound" });
  });
});
