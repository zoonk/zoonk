import { prisma } from "@zoonk/db";
import { courseFixture } from "@zoonk/testing/fixtures/courses";
import { planItemFixture } from "@zoonk/testing/fixtures/goals";
import { organizationFixture } from "@zoonk/testing/fixtures/orgs";
import { userFixture } from "@zoonk/testing/fixtures/users";
import { describe, expect, it } from "vitest";
import { mockSession } from "../_test-utils/mock-session";
import { courseGoalFixture } from "../view-models/_test-utils/course-goal";
import { continueGoalAtNextLevel } from "./continue-goal-at-next-level";
import { loadNextLevelOffer } from "./next-level-offer";

const FINISHED = ["done", "done", "testedOut", "done"] as const;

async function finishedGoal() {
  const user = await userFixture();
  const fixture = await courseGoalFixture({ statuses: [...FINISHED], userId: user.id });

  await prisma.plan.update({ data: { inputsKey: "path:saved" }, where: { id: fixture.plan.id } });

  mockSession(user.id);

  return { ...fixture, user };
}

describe(loadNextLevelOffer, () => {
  it("offers nothing while a lesson or a challenge the goal needs is left", async () => {
    const { goal, plan } = await finishedGoal();
    const boss = await planItemFixture({ kind: "boss", planId: plan.id, position: 100 });

    await expect(loadNextLevelOffer(goal.id)).resolves.toBeNull();

    await prisma.planItem.update({ data: { status: "done" }, where: { id: boss.id } });

    await expect(loadNextLevelOffer(goal.id)).resolves.toMatchObject({ kind: "level" });

    await prisma.planItem.updateMany({
      data: { status: "todo" },
      where: { kind: "lesson", planId: plan.id },
    });

    await expect(loadNextLevelOffer(goal.id)).resolves.toBeNull();
  });

  it("offers the course's next band, and the goal that already continues there", async () => {
    const { goal } = await finishedGoal();
    const offer = { goalId: goal.id, kind: "level", level: "beginner", title: goal.displayName };

    await expect(loadNextLevelOffer(goal.id)).resolves.toStrictEqual({
      ...offer,
      startedGoalId: null,
    });

    const started = await continueGoalAtNextLevel(goal.id);

    await expect(loadNextLevelOffer(goal.id)).resolves.toStrictEqual({
      ...offer,
      startedGoalId: started.status === "created" ? started.goal.id : "not created",
    });
  });

  it("raises a language's aim in place until its top one", async () => {
    const { goal } = await finishedGoal();

    const aimFor = (targetScore: string) =>
      prisma.goal.update({
        data: { details: { level: "none", targetScore }, kind: "language", targetLanguage: "es" },
        where: { id: goal.id },
      });

    await aimFor("B1+");

    await expect(loadNextLevelOffer(goal.id)).resolves.toStrictEqual({
      from: "B1",
      goalId: goal.id,
      kind: "aim",
      to: "B2",
    });

    await aimFor("C1");

    await expect(loadNextLevelOffer(goal.id)).resolves.toBeNull();
  });

  it("offers the plan's other public courses where there's no next level", async () => {
    const { course, goal, plan, skills } = await finishedGoal();
    const organization = await organizationFixture();

    const [related, hidden] = await Promise.all([
      courseFixture({ isPublished: true, organizationId: organization.id, visibility: "public" }),
      courseFixture({ isPublished: false, organizationId: organization.id, visibility: "public" }),
    ]);

    await Promise.all([
      prisma.goal.update({ data: { kind: "exam" }, where: { id: goal.id } }),
      prisma.plan.update({
        data: {
          graph: {
            skills: skills.map((skill) => ({
              courseIds: [course.id, related.id, hidden.id],
              lessons: 1,
              name: skill.name,
              phase: 0,
              skillId: skill.id,
            })),
          },
        },
        where: { id: plan.id },
      }),
    ]);

    await expect(loadNextLevelOffer(goal.id)).resolves.toStrictEqual({
      courses: [
        {
          brandSlug: organization.slug,
          courseId: related.id,
          courseSlug: related.slug,
          title: related.title,
        },
      ],
      goalId: goal.id,
      kind: "related",
    });
  });
});
