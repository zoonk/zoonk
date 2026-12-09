import { prisma } from "@zoonk/db";
import { goalFixture, planFixture, planItemFixture } from "@zoonk/testing/fixtures/goals";
import { learningProfileFixture } from "@zoonk/testing/fixtures/learning-profiles";
import { libraryChapterFixture } from "@zoonk/testing/fixtures/library-chapters";
import { skillFixture } from "@zoonk/testing/fixtures/skills";
import { userFixture } from "@zoonk/testing/fixtures/users";
import { describe, expect, it } from "vitest";
import { mockAccountSession, mockSession } from "../../_test-utils/mock-session";
import { learnerGoalFixture } from "../../learner/_test-utils/learner-goal";
import { getLearnerSummary } from "../../learner/summary/get-learner-summary";
import { signedInCourseGoal } from "../_test-utils/course-goal";
import { getPlanTabView } from "./get-plan-view";

async function readStates() {
  const result = await getPlanTabView();
  return result.status === "ready" ? result.view.plan.phases.map((phase) => phase.state) : [];
}

async function readStatus() {
  const result = await getPlanTabView();
  return result.status === "ready" ? result.view.plan.status : null;
}

describe(getPlanTabView, () => {
  it("shows the first active goal when none was picked yet, as Today does", async () => {
    const user = await userFixture();

    const [paused, active] = await Promise.all([
      learnerGoalFixture({ phases: [1], userId: user.id }),
      learnerGoalFixture({ phases: [1], userId: user.id }),
    ]);

    await prisma.goal.update({ data: { status: "paused" }, where: { id: paused.goal.id } });
    mockSession(user.id);

    await expect(getPlanTabView()).resolves.toMatchObject({
      status: "ready",
      view: { goal: { id: active.goal.id }, plan: { planId: active.plan.id } },
    });
  });

  it("opens the plan and marks the goal ready once its path questions are answered", async () => {
    const user = await userFixture();
    const { goal } = await learnerGoalFixture({ phases: [1], userId: user.id });

    await prisma.goal.update({
      data: {
        details: {
          answered: ["contentCountry", "level", "purpose", "reason", "role"],
          placementDeclined: true,
        },
        planRevealedAt: null,
      },
      where: { id: goal.id },
    });

    mockAccountSession({ user });

    await expect(getPlanTabView({ goalId: goal.id })).resolves.toMatchObject({ status: "ready" });

    await expect(getLearnerSummary()).resolves.toMatchObject({
      goals: expect.arrayContaining([expect.objectContaining({ id: goal.id, isSettingUp: false })]),
    });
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

    await expect(getPlanTabView()).resolves.toMatchObject({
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
                  title: "Quantum physics",
                  writing: false,
                },
                {
                  skills: [],
                  state: "current",
                  testedOut: false,
                  title: "Vectors",
                  writing: false,
                },
                {
                  skills: [],
                  state: "upcoming",
                  testedOut: false,
                  title: "Quantum physics",
                  writing: true,
                },
              ],
            },
          ],
        },
      },
    });
  });

  it("marks no phase current once nothing is left, but keeps one whose challenge waits", async () => {
    const { goal, plan } = await signedInCourseGoal({
      statuses: ["done", "testedOut", "done", "done"],
    });

    await expect(readStates()).resolves.toStrictEqual(["done", "done"]);

    await prisma.planItem.updateMany({
      data: { status: "skipped" },
      where: { planId: plan.id, position: 3 },
    });

    await expect(readStates()).resolves.toStrictEqual(["done", "done"]);

    await prisma.goal.update({
      data: { targetDate: new Date("2099-01-01T00:00:00.000Z") },
      where: { id: goal.id },
    });

    await expect(readStates()).resolves.toStrictEqual(["done", "unfinished"]);

    await planItemFixture({ kind: "boss", phase: 1, planId: plan.id, titleSnapshot: "Challenge" });

    await expect(readStates()).resolves.toStrictEqual(["done", "current"]);
  });

  it("reads finished pace from the work completed, and past its date with lessons left", async () => {
    const { goal, plan } = await signedInCourseGoal({ statuses: ["done", "done", "done", "done"] });
    const today = new Date();

    const items = await prisma.planItem.findMany({
      orderBy: { position: "asc" },
      where: { planId: plan.id },
    });

    await Promise.all(
      items.map((item, index) =>
        prisma.planItem.update({
          data: {
            scheduledFor: new Date(
              Date.UTC(today.getUTCFullYear(), today.getUTCMonth(), today.getUTCDate() + 5 + index),
            ),
          },
          where: { id: item.id },
        }),
      ),
    );

    await expect(readStatus()).resolves.toStrictEqual({ kind: "finished" });

    await Promise.all([
      prisma.planItem.updateMany({
        data: { status: "skipped" },
        where: { planId: plan.id, position: 3 },
      }),
      prisma.goal.update({
        data: {
          targetDate: new Date(
            Date.UTC(today.getUTCFullYear(), today.getUTCMonth(), today.getUTCDate() - 1),
          ),
        },
        where: { id: goal.id },
      }),
    ]);

    await expect(readStatus()).resolves.toStrictEqual({ kind: "pastDate", lessons: 1 });
  });

  it("says when there's no goal, no session or someone else's goal", async () => {
    const [user, other] = await Promise.all([userFixture(), userFixture()]);
    const { goal } = await learnerGoalFixture({ phases: [1], userId: other.id });

    mockSession(user.id);

    await expect(getPlanTabView()).resolves.toStrictEqual({ status: "noGoal" });

    await expect(getPlanTabView({ goalId: goal.id })).resolves.toStrictEqual({
      status: "notFound",
    });

    mockSession(null);

    await expect(getPlanTabView()).resolves.toStrictEqual({ status: "unauthorized" });
  });
});
