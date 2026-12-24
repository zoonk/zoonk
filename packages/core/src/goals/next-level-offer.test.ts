import { found, prisma } from "@zoonk/db";
import { courseFixture } from "@zoonk/testing/fixtures/courses";
import { planItemFixture } from "@zoonk/testing/fixtures/goals";
import { organizationFixture } from "@zoonk/testing/fixtures/orgs";
import { productFixture } from "@zoonk/testing/fixtures/products";
import { userFixture } from "@zoonk/testing/fixtures/users";
import { describe, expect, it } from "vitest";
import { mockSession } from "../_test-utils/mock-session";
import { getGoalPath } from "../plans/get-goal-plan";
import { getGoalNext } from "../stops/get-goal-next";
import { courseGoalFixture } from "../view-models/_test-utils/course-goal";
import { continueGoalAtNextLevel } from "./continue-goal-at-next-level";
import { loadNextLevelOffer } from "./next-level-offer";
import { findCoursePathStart, startCoursePath } from "./start-course-goal";

const FINISHED = ["done", "done", "testedOut", "done"] as const;

async function finishedGoal() {
  const user = await userFixture();
  const fixture = await courseGoalFixture({ statuses: [...FINISHED], userId: user.id });

  await found(
    prisma.orm.public.Plan.where({ id: fixture.plan.id }).updateAll({ inputsKey: "stages:saved" }),
  );

  mockSession(user.id);

  return { ...fixture, user };
}

describe(loadNextLevelOffer, () => {
  it("offers nothing while a lesson or a challenge the goal needs is left", async () => {
    const { goal, plan } = await finishedGoal();
    const boss = await planItemFixture({ kind: "boss", planId: plan.id, position: 100 });

    await expect(loadNextLevelOffer(goal.id)).resolves.toBeNull();

    await found(prisma.orm.public.PlanItem.where({ id: boss.id }).updateAll({ status: "done" }));

    await expect(loadNextLevelOffer(goal.id)).resolves.toMatchObject({ kind: "level" });

    await prisma.orm.public.PlanItem.where({ kind: "lesson", planId: plan.id }).updateAndCount({
      status: "todo",
    });

    await expect(loadNextLevelOffer(goal.id)).resolves.toBeNull();
  });

  it("offers the course's next band, and the goal that already continues there", async () => {
    const { course, goal } = await finishedGoal();
    await found(prisma.orm.public.Course.where({ id: course.id }).updateAll({ isPublished: true }));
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

  it("keeps question, private and unpublished courses out of field links", async () => {
    const { course, goal, user } = await finishedGoal();

    await found(
      prisma.orm.public.Goal.where({ id: goal.id }).updateAll({ details: { breadth: "bounded" } }),
    );

    await expect(loadNextLevelOffer(goal.id)).resolves.not.toHaveProperty("field");

    await found(
      prisma.orm.public.Course.where({ id: course.id }).updateAll({
        format: "question",
        isPublished: true,
      }),
    );

    await expect(loadNextLevelOffer(goal.id)).resolves.not.toHaveProperty("field");
    await expect(findCoursePathStart(course.id)).resolves.toMatchObject({ goalId: goal.id });

    await found(
      prisma.orm.public.Course.where({ id: course.id }).updateAll({
        format: "core",
        organizationId: null,
        userId: user.id,
        visibility: "private",
      }),
    );

    await expect(loadNextLevelOffer(goal.id)).resolves.toBeNull();
    await expect(findCoursePathStart(course.id)).resolves.toMatchObject({ goalId: goal.id });
  });

  it("resumes a whole product or career plan even when the original ask sounded narrow", async () => {
    const { course, goal, organization } = await finishedGoal();
    const product = await productFixture({ organizationId: organization.id });
    const details = { breadth: "bounded" };

    await found(prisma.orm.public.Course.where({ id: course.id }).updateAll({ isPublished: true }));

    await found(
      prisma.orm.public.Goal.where({ id: goal.id }).updateAll({
        details: { ...details, purpose: "careerChange" },
      }),
    );

    await expect(findCoursePathStart(course.id)).resolves.toMatchObject({ goalId: goal.id });
    await expect(loadNextLevelOffer(goal.id)).resolves.not.toHaveProperty("field");

    await found(
      prisma.orm.public.Goal.where({ id: goal.id }).updateAll({ details, productId: product.id }),
    );

    await expect(findCoursePathStart(course.id)).resolves.toMatchObject({ goalId: goal.id });
    await expect(loadNextLevelOffer(goal.id)).resolves.not.toHaveProperty("field");

    await found(
      prisma.orm.public.Course.where({ id: course.id }).updateAll({ productId: product.id }),
    );

    const next = await continueGoalAtNextLevel(goal.id);

    expect(next.status).toBe("created");

    await expect(findCoursePathStart(course.id)).resolves.toMatchObject({
      goalId: next.status === "created" ? next.goal.id : null,
    });
  });

  it("offers the whole field beside the question on Plan, Today and the last lesson", async () => {
    const { course, goal, organization } = await finishedGoal();
    const title = "Energy levels in an atom";

    await Promise.all([
      found(
        prisma.orm.public.Goal.where({ id: goal.id }).updateAll({
          details: { breadth: "bounded" },
          displayName: title,
        }),
      ),
      found(prisma.orm.public.Course.where({ id: course.id }).updateAll({ isPublished: true })),
    ]);

    const field = {
      brandSlug: organization.slug,
      courseId: course.id,
      courseSlug: course.slug,
      title: course.title,
    };

    const offer = {
      field,
      goalId: goal.id,
      kind: "level",
      level: "beginner",
      startedGoalId: null,
      title,
    };

    await expect(loadNextLevelOffer(goal.id)).resolves.toStrictEqual(offer);
    await expect(getGoalPath(goal.id)).resolves.toMatchObject({ plan: { next: offer } });

    await expect(getGoalNext({ goalId: goal.id })).resolves.toMatchObject({
      next: { offer, status: "finished" },
    });

    await prisma.orm.public.CourseChapter.where({
      courseId: course.id,
      level: "overview",
    }).updateAndCount({ level: "advanced" });

    await expect(loadNextLevelOffer(goal.id)).resolves.toStrictEqual({
      courses: [field],
      goalId: goal.id,
      kind: "related",
    });
  });

  it("starts and resumes the field separately even when the question continues", async () => {
    const { course, goal } = await finishedGoal();

    await Promise.all([
      found(
        prisma.orm.public.Goal.where({ id: goal.id }).updateAll({
          details: { breadth: "bounded" },
        }),
      ),
      found(prisma.orm.public.Course.where({ id: course.id }).updateAll({ isPublished: true })),
    ]);

    await expect(findCoursePathStart(course.id)).resolves.toBeNull();

    const request = { courseId: course.id, input: { level: "none" as const } };
    const field = await startCoursePath(request);

    expect(field).toMatchObject({ goal: { title: course.title }, status: "created" });

    const next = await continueGoalAtNextLevel(goal.id);

    expect(next.status).toBe("created");

    const goalId = field.status === "created" ? field.goal.id : null;

    await expect(findCoursePathStart(course.id)).resolves.toMatchObject({ goalId });

    await expect(startCoursePath(request)).resolves.toMatchObject({
      goal: { id: goalId },
      status: "existing",
    });

    await expect(loadNextLevelOffer(goal.id)).resolves.toMatchObject({
      field: { courseId: course.id },
      startedGoalId: next.status === "created" ? next.goal.id : null,
    });
  });

  it("raises a language's aim in place until its top one", async () => {
    const { goal } = await finishedGoal();

    const aimFor = (targetScore: string) =>
      found(
        prisma.orm.public.Goal.where({ id: goal.id }).updateAll({
          details: { level: "none", targetScore },
          kind: "language",
          targetLanguage: "es",
        }),
      );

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
      found(prisma.orm.public.Goal.where({ id: goal.id }).updateAll({ kind: "exam" })),
      found(
        prisma.orm.public.Plan.where({ id: plan.id }).updateAll({
          graph: {
            skills: skills.map((skill) => ({
              courseIds: [course.id, related.id, hidden.id],
              lessons: 1,
              name: skill.name,
              round: 0,
              skillId: skill.id,
            })),
          },
        }),
      ),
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
