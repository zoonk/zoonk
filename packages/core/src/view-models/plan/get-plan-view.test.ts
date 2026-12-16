import { prisma } from "@zoonk/db";
import { goalFixture, planFixture, planItemFixture } from "@zoonk/testing/fixtures/goals";
import { learningProfileFixture } from "@zoonk/testing/fixtures/learning-profiles";
import { libraryChapterFixture } from "@zoonk/testing/fixtures/library-chapters";
import { skillFixture } from "@zoonk/testing/fixtures/skills";
import { userFixture } from "@zoonk/testing/fixtures/users";
import { describe, expect, it } from "vitest";
import { mockAccountSession, mockSession } from "../../_test-utils/mock-session";
import { listCurrentUserGoalPaths } from "../../goals/list-current-user-goals";
import { markPlanRevealed } from "../../goals/mark-plan-revealed";
import { updatePathGoal } from "../../goals/update-goal";
import { learnerGoalFixture } from "../../learner/_test-utils/learner-goal";
import { getLearnerSummary } from "../../learner/summary/get-learner-summary";
import { getToday } from "../today/get-today";
import { getPlanTabPathView } from "./get-plan-view";

describe(getPlanTabPathView, () => {
  it("shows the first active goal when none was picked yet, as Today does", async () => {
    const user = await userFixture();

    const [paused, active] = await Promise.all([
      learnerGoalFixture({ phases: [1], userId: user.id }),
      learnerGoalFixture({ phases: [1], userId: user.id }),
    ]);

    await prisma.goal.update({ data: { status: "paused" }, where: { id: paused.goal.id } });
    mockSession(user.id);

    await expect(getPlanTabPathView()).resolves.toMatchObject({
      status: "ready",
      view: { goal: { id: active.goal.id }, plan: { planId: active.plan.id } },
    });
  });

  it("starts fresh when even the stored selection is archived", async () => {
    const user = await userFixture();
    mockAccountSession({ user });
    const archived = await goalFixture({ status: "archived", userId: user.id });
    await learningProfileFixture({ activeGoalId: archived.id, userId: user.id });

    await expect(getToday({})).resolves.toMatchObject({ status: "noGoal" });
    await expect(getPlanTabPathView()).resolves.toStrictEqual({ status: "noGoal" });
    await expect(getLearnerSummary()).resolves.toMatchObject({ activeGoalId: null, goals: [] });
  });

  it("keeps a paused goal reachable from Today, Plan and the switcher after archive", async () => {
    const user = await userFixture();
    mockAccountSession({ user });
    const { goal } = await learnerGoalFixture({ phases: [1], userId: user.id });
    const current = await goalFixture({ userId: user.id });
    await learningProfileFixture({ activeGoalId: current.id, userId: user.id });
    await updatePathGoal({ goalId: goal.id, input: { status: "paused" } });
    await updatePathGoal({ goalId: current.id, input: { status: "archived" } });

    await expect(
      prisma.userLearningProfile.findUniqueOrThrow({ where: { userId: user.id } }),
    ).resolves.toMatchObject({ activeGoalId: goal.id });

    // Older profiles lost the selection on archive.
    await prisma.userLearningProfile.update({
      data: { activeGoalId: null },
      where: { userId: user.id },
    });

    await expect(getToday({})).resolves.toMatchObject({ status: "goalNotActive" });

    await expect(getPlanTabPathView()).resolves.toMatchObject({
      status: "ready",
      view: { goal: { id: goal.id } },
    });

    await expect(getLearnerSummary()).resolves.toMatchObject({
      activeGoalId: goal.id,
      goals: [{ id: goal.id, isActive: true, status: "paused" }],
    });

    await expect(listCurrentUserGoalPaths()).resolves.toMatchObject({ activeGoalId: goal.id });

    await expect(
      updatePathGoal({ goalId: goal.id, input: { status: "active" } }),
    ).resolves.toMatchObject({ goal: { isActive: true, status: "active" }, status: "updated" });
  });

  it("opens the plan whatever setup questions are left, and sends the goal to setup until it was shown", async () => {
    const user = await userFixture();
    const { goal } = await learnerGoalFixture({ phases: [1], userId: user.id });

    await prisma.goal.update({
      data: { details: {}, planRevealedAt: null },
      where: { id: goal.id },
    });

    mockAccountSession({ user });

    await expect(getPlanTabPathView({ goalId: goal.id })).resolves.toMatchObject({
      status: "ready",
    });

    const readSettingUp = async () => {
      const summary = await getLearnerSummary();
      return summary?.goals.find(({ id }) => id === goal.id)?.isSettingUp;
    };

    await expect(readSettingUp()).resolves.toBe(true);

    await markPlanRevealed(goal.id);

    await expect(readSettingUp()).resolves.toBe(false);
  });

  it("keeps tested-out stand-ins apart from those still being written, never current", async () => {
    const user = await userFixture();
    const goal = await goalFixture({ details: { placementDeclined: true }, userId: user.id });

    const [fractions, vectors, settled, waiting] = await Promise.all([
      libraryChapterFixture({ title: "Fractions" }),
      libraryChapterFixture({ title: "Vectors" }),
      skillFixture({ name: "Read a fraction as a division" }),
      skillFixture({ name: "Add vectors" }),
    ]);

    const plan = await planFixture({
      goalId: goal.id,
      graph: {
        phases: [{ milestone: null, name: "The math physics uses" }],
        skills: [settled, waiting].map((skill) => ({
          area: "Quantum physics",
          lessons: 20,
          name: skill.name,
          phase: 0,
          skillId: skill.id,
        })),
      },
      phases: [{ name: "The math physics uses" }],
    });

    await Promise.all([
      planItemFixture({
        chapterId: fractions.id,
        planId: plan.id,
        position: 0,
        status: "testedOut",
      }),
      planItemFixture({
        planId: plan.id,
        position: 1,
        skillId: settled.id,
        status: "testedOut",
        titleSnapshot: settled.name,
      }),
      planItemFixture({ chapterId: vectors.id, planId: plan.id, position: 2 }),
      planItemFixture({
        planId: plan.id,
        position: 3,
        skillId: waiting.id,
        titleSnapshot: waiting.name,
      }),
      learningProfileFixture({ activeGoalId: goal.id, userId: user.id }),
    ]);

    mockSession(user.id);

    await expect(getPlanTabPathView()).resolves.toMatchObject({
      status: "ready",
      view: {
        plan: {
          phases: [
            {
              chapters: [
                { skills: [], state: "done", testedOut: true, title: "Fractions", writing: false },
                {
                  skills: ["Read a fraction as a division"],
                  state: "done",
                  testedOut: true,
                  title: "Read a fraction as a division",
                  writing: false,
                },
                { skills: [], state: "current", testedOut: false, title: "Vectors", writing: true },
                {
                  skills: [],
                  state: "upcoming",
                  testedOut: false,
                  title: "Add vectors",
                  writing: true,
                },
              ],
            },
          ],
        },
      },
    });
  });

  it("says when there's no goal, no session or someone else's goal", async () => {
    const [user, other] = await Promise.all([userFixture(), userFixture()]);
    const { goal } = await learnerGoalFixture({ phases: [1], userId: other.id });

    mockSession(user.id);

    await expect(getPlanTabPathView()).resolves.toStrictEqual({ status: "noGoal" });

    await expect(getPlanTabPathView({ goalId: goal.id })).resolves.toStrictEqual({
      status: "notFound",
    });

    mockSession(null);

    await expect(getPlanTabPathView()).resolves.toStrictEqual({ status: "unauthorized" });
  });
});
