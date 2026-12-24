import { type PlanItemStatus, found, prisma } from "@zoonk/db";
import { userFixture } from "@zoonk/testing/fixtures/users";
import { describe, expect, it } from "vitest";
import { mockSession } from "../../_test-utils/mock-session";
import { courseGoalFixture, signedInCourseGoal } from "../_test-utils/course-goal";
import { getPlanTabPathView } from "./get-plan-view";

async function readPlan() {
  const result = await getPlanTabPathView();
  return result.status === "ready" ? result.view.plan : null;
}

describe("the plan's course", () => {
  it("says which course the plan is built from, and is finished once every lesson was studied or tested out", async () => {
    const { course, items, organization } = await signedInCourseGoal({
      statuses: ["done", "todo", "todo", "todo"],
    });

    const setStatuses = (statuses: PlanItemStatus[]) =>
      Promise.all(
        items.map((item, index) =>
          found(
            prisma.orm.public.PlanItem.where({ id: item.id }).updateAll({
              status: statuses[index],
            }),
          ),
        ),
      );

    const plan = await readPlan();

    expect(plan?.state).toBeNull();

    expect(plan?.course).toMatchObject({
      brandSlug: organization.slug,
      courseId: course.id,
      nextLevel: "beginner",
      planChapterCount: 2,
      title: "Quantum physics",
    });

    expect(
      plan?.course?.levels.filter((level) => level.inPlan).map((level) => level.level),
    ).toStrictEqual(["overview"]);

    await setStatuses(["done", "testedOut", "testedOut", "done"]);
    const finished = await readPlan();

    expect(finished?.state).toBe("finished");
  });

  it("has no levels or public page for a private course", async () => {
    const user = await userFixture();
    const { course, goal } = await courseGoalFixture({ userId: user.id });

    await found(
      prisma.orm.public.Course.where({ id: course.id }).updateAll({
        organizationId: null,
        userId: user.id,
        visibility: "private",
      }),
    );

    mockSession(user.id);
    const result = await getPlanTabPathView({ goalId: goal.id });
    const plan = result.status === "ready" ? result.view.plan : null;

    expect(plan?.course).toMatchObject({ brandSlug: null, levels: [], nextLevel: null });
  });
});
