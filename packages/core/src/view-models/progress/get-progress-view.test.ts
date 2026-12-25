import { db, eq, tables } from "@zoonk/db";
import { plannedSkills } from "@zoonk/testing/fixtures/goals";
import {
  attemptFixture,
  learnerSkillFixture,
  mistakeFixture,
  playableMistakeFixture,
} from "@zoonk/testing/fixtures/learner";
import { learningProfileFixture } from "@zoonk/testing/fixtures/learning-profiles";
import { userFixture } from "@zoonk/testing/fixtures/users";
import { MS_PER_DAY } from "@zoonk/utils/date";
import { describe, expect, it } from "vitest";
import { mockSession } from "../../_test-utils/mock-session";
import { signInLearner } from "../../_test-utils/sign-in-learner";
import { learnerGoalFixture } from "../../learner/_test-utils/learner-goal";
import { getPathProgressView } from "./get-progress-view";

const daysAgo = (days: number) => new Date(Date.now() - days * MS_PER_DAY);

async function setup() {
  const user = await userFixture();
  const fixture = await learnerGoalFixture({ itemsPerSkill: 1, rounds: [2, 2], userId: user.id });
  await learningProfileFixture({ activeGoalId: fixture.goal.id, userId: user.id });
  mockSession(user.id);
  return { ...fixture, user };
}

function fadedSkill({ days, skillId, userId }: { days: number; skillId: string; userId: string }) {
  return Promise.all([
    learnerSkillFixture({
      createdAt: daysAgo(days),
      difficulty: 5,
      lastReviewedAt: daysAgo(days),
      recallDays: 1,
      reps: 1,
      skillId,
      stability: 1,
      state: "learning",
      userId,
    }),
    attemptFixture({ answeredAt: daysAgo(days), skillId, userId }),
  ]);
}

function solidSkill({ skillId, userId }: { skillId: string; userId: string }) {
  return learnerSkillFixture({
    lastReviewedAt: daysAgo(1),
    recallDays: 2,
    reps: 3,
    skillId,
    stability: 10,
    state: "solid",
    userId,
  });
}

describe(getPathProgressView, () => {
  it("requires a session and an own goal", async () => {
    const { goal } = await setup();

    mockSession(null);

    await expect(getPathProgressView()).resolves.toStrictEqual({ status: "unauthorized" });

    await signInLearner();

    await expect(getPathProgressView({ goalId: goal.id })).resolves.toStrictEqual({
      status: "notFound",
    });

    await expect(getPathProgressView()).resolves.toStrictEqual({ status: "noGoal" });
  });

  it("shows preparation with what's fading, and open mistakes", async () => {
    const { goal, skills, user } = await setup();

    await Promise.all([
      fadedSkill({ days: 5, skillId: skills[0]?.id ?? "", userId: user.id }),
      fadedSkill({ days: 20, skillId: skills[2]?.id ?? "", userId: user.id }),
      playableMistakeFixture({ skillId: skills[0]?.id ?? null, userId: user.id }),
      mistakeFixture({ skillId: skills[1]?.id ?? null, status: "fixed", userId: user.id }),
    ]);

    const result = await getPathProgressView();
    const progress = result.status === "ready" ? result.progress : null;

    expect(progress?.goal).toMatchObject({ id: goal.id, title: goal.title });
    expect(progress?.preparation?.goalId).toBe(goal.id);
    expect(progress?.preparation?.estimatedScore).toBeNull();
    expect(progress?.preparation?.skills).toMatchObject({ fading: 2, total: 4 });
    expect(progress?.mistakes).toStrictEqual({ open: 1 });
  });

  it("shows what's still needed by chapter, with the plan's time for it", async () => {
    const { chapters, skills, user } = await setup();

    await Promise.all([
      solidSkill({ skillId: skills[0]?.id ?? "", userId: user.id }),
      fadedSkill({ days: 2, skillId: skills[1]?.id ?? "", userId: user.id }),
    ]);

    const result = await getPathProgressView();
    const needed = result.status === "ready" ? result.progress.stillNeeded : null;

    expect(needed?.rule).toBe("solid");
    expect(needed?.left).toBe(3);

    expect(
      needed?.areas.map((area) => [area.areaId, area.left.map((item) => item.name), area.total]),
    ).toStrictEqual([
      [chapters[0]?.id, ["Skill 2"], 2],
      [chapters[1]?.id, ["Skill 3", "Skill 4"], 2],
    ]);
  });

  it("asks an exam for Solid only on skills that weigh a lot", async () => {
    const { goal, plan, skills, user } = await setup();

    await db.update(tables.goals).set({ kind: "exam" }).where(eq(tables.goals.id, goal.id));

    await db
      .update(tables.plans)
      .set({
        graph: {
          skills: plannedSkills(
            skills.map((skill, index) => ({
              ...skill,
              area: "Math",
              round: index < 2 ? 0 : 1,
              weight: index === 1 ? 5 : 1,
            })),
          ),
        },
      })
      .where(eq(tables.plans.id, plan.id));

    await Promise.all(
      skills.map((skill) => fadedSkill({ days: 2, skillId: skill.id, userId: user.id })),
    );

    const result = await getPathProgressView();
    const needed = result.status === "ready" ? result.progress.stillNeeded : null;

    expect(needed?.rule).toBe("examWeighted");

    expect(needed?.areas.flatMap((area) => area.left.map((item) => item.name))).toStrictEqual([
      "Skill 2",
    ]);
  });

  it("keeps a quick explanation's progress without a preparation to show", async () => {
    const { goal } = await setup();
    await db.update(tables.goals).set({ kind: "explain" }).where(eq(tables.goals.id, goal.id));

    const result = await getPathProgressView();

    expect(result).toMatchObject({
      progress: { preparation: null, stillNeeded: { areas: [], left: 0 } },
      status: "ready",
    });
  });
});
