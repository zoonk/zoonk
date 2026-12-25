import { db, eq, foundRow, matching, tables } from "@zoonk/db";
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

  await db
    .update(tables.plans)
    .set({ inputsKey: "stages:saved" })
    .where(eq(tables.plans.id, fixture.plan.id));

  mockSession(user.id);

  return { ...fixture, user };
}

describe(loadNextLevelOffer, () => {
  it("offers nothing while a lesson or a challenge the goal needs is left", async () => {
    const { goal, plan } = await finishedGoal();
    const boss = await planItemFixture({ kind: "boss", planId: plan.id, position: 100 });

    await expect(loadNextLevelOffer(goal.id)).resolves.toBeNull();

    await db
      .update(tables.planItems)
      .set({ status: "done" })
      .where(eq(tables.planItems.id, boss.id));

    await expect(loadNextLevelOffer(goal.id)).resolves.toMatchObject({ kind: "level" });

    await db
      .update(tables.planItems)
      .set({ status: "todo" })
      .where(matching.planItems({ kind: "lesson", planId: plan.id }));

    await expect(loadNextLevelOffer(goal.id)).resolves.toBeNull();
  });

  it("offers the course's next band, and the goal that already continues there", async () => {
    const { course, goal } = await finishedGoal();

    await db
      .update(tables.courses)
      .set({ isPublished: true })
      .where(eq(tables.courses.id, course.id));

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

    await db
      .update(tables.goals)
      .set({ details: { breadth: "bounded" } })
      .where(eq(tables.goals.id, goal.id));

    await expect(loadNextLevelOffer(goal.id)).resolves.not.toHaveProperty("field");

    await db
      .update(tables.courses)
      .set({ format: "question", isPublished: true })
      .where(eq(tables.courses.id, course.id));

    await expect(loadNextLevelOffer(goal.id)).resolves.not.toHaveProperty("field");
    await expect(findCoursePathStart(course.id)).resolves.toMatchObject({ goalId: goal.id });

    await db
      .update(tables.courses)
      .set({ format: "core", organizationId: null, userId: user.id, visibility: "private" })
      .where(eq(tables.courses.id, course.id));

    await expect(loadNextLevelOffer(goal.id)).resolves.toBeNull();
    await expect(findCoursePathStart(course.id)).resolves.toMatchObject({ goalId: goal.id });
  });

  it("resumes a whole product or career plan even when the original ask sounded narrow", async () => {
    const { course, goal, organization } = await finishedGoal();
    const product = await productFixture({ organizationId: organization.id });
    const details = { breadth: "bounded" };

    await db
      .update(tables.courses)
      .set({ isPublished: true })
      .where(eq(tables.courses.id, course.id));

    await db
      .update(tables.goals)
      .set({ details: { ...details, purpose: "careerChange" } })
      .where(eq(tables.goals.id, goal.id));

    await expect(findCoursePathStart(course.id)).resolves.toMatchObject({ goalId: goal.id });
    await expect(loadNextLevelOffer(goal.id)).resolves.not.toHaveProperty("field");

    await db
      .update(tables.goals)
      .set({ details, productId: product.id })
      .where(eq(tables.goals.id, goal.id));

    await expect(findCoursePathStart(course.id)).resolves.toMatchObject({ goalId: goal.id });
    await expect(loadNextLevelOffer(goal.id)).resolves.not.toHaveProperty("field");

    await db
      .update(tables.courses)
      .set({ productId: product.id })
      .where(eq(tables.courses.id, course.id));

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
      db
        .update(tables.goals)
        .set({ details: { breadth: "bounded" }, displayName: title })
        .where(eq(tables.goals.id, goal.id)),
      db.update(tables.courses).set({ isPublished: true }).where(eq(tables.courses.id, course.id)),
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

    await db
      .update(tables.courseChapters)
      .set({ level: "advanced" })
      .where(matching.courseChapters({ courseId: course.id, level: "overview" }));

    await expect(loadNextLevelOffer(goal.id)).resolves.toStrictEqual({
      courses: [field],
      goalId: goal.id,
      kind: "related",
    });
  });

  it("starts and resumes the field separately even when the question continues", async () => {
    const { course, goal } = await finishedGoal();

    await Promise.all([
      db
        .update(tables.goals)
        .set({ details: { breadth: "bounded" } })
        .where(eq(tables.goals.id, goal.id)),
      db.update(tables.courses).set({ isPublished: true }).where(eq(tables.courses.id, course.id)),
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
      db
        .update(tables.goals)
        .set({ details: { level: "none", targetScore }, kind: "language", targetLanguage: "es" })
        .where(eq(tables.goals.id, goal.id))
        .returning()
        .then(foundRow);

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
      db.update(tables.goals).set({ kind: "exam" }).where(eq(tables.goals.id, goal.id)),
      db
        .update(tables.plans)
        .set({
          graph: {
            skills: skills.map((skill) => ({
              courseIds: [course.id, related.id, hidden.id],
              lessons: 1,
              name: skill.name,
              round: 0,
              skillId: skill.id,
            })),
          },
        })
        .where(eq(tables.plans.id, plan.id)),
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
