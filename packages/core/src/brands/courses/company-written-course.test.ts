import { prisma } from "@zoonk/db";
import { userFixture } from "@zoonk/testing/fixtures/users";
import { describe, expect, it } from "vitest";
import { signInAs } from "../../_test-utils/brand-member";
import { companyWorld } from "../../_test-utils/company-world";
import { prepareCourseGoalPlan } from "../../goals/prepare-course-goal-plan";
import { startCoursePath } from "../../goals/start-course-goal";
import { loadPlanCourse } from "../../plans/_utils/plan-course";
import { loadPathItems } from "../../plans/path/path-items";
import { refreshGoalPath } from "../../plans/refresh-goal-path";
import { getPathOnboarding } from "../../view-models/onboarding/get-onboarding";
import { publishBrandChanges } from "../changes/publish-brand-changes";
import { startTeamCourse } from "./start-team-course";

const CHAPTERS = [
  {
    description: "Before a bike leaves the shop.",
    lessons: [
      { description: "Who signs, and where.", title: "Get two initials" },
      { description: "What to look at first.", title: "Check the brakes" },
    ],
    title: "Lend a bike",
  },
  {
    description: "When it comes back.",
    lessons: [{ description: "What to write down.", title: "Note the damage" }],
    title: "Take a bike back",
  },
];

/** A course the company's own people, or their AI, wrote: every chapter and lesson is theirs. */
async function writtenCourse(audience: "public" | "team") {
  const { organizationId, owner } = await companyWorld();
  await signInAs(owner);

  const published = await publish(organizationId, {
    create: {
      audience,
      chapters: CHAPTERS,
      description: "Lend bikes the way we do.",
      language: "en",
      title: "Loaner bikes",
    },
    model: "Course",
  });

  expect(published).toMatchObject({ fixes: [{ status: "applied" }], status: "published" });

  const course = await prisma.orm.public.Course.where({ organizationId, title: "Loaner bikes" })
    .include("courseChapters", (courseChapters) =>
      courseChapters.orderBy((courseChapter) => courseChapter.position.asc()),
    )
    .firstOrThrow();

  return {
    chapterIds: course.courseChapters.map((place) => place.chapterId),
    courseId: course.id,
    organizationId,
  };
}

function publish(organizationId: string, change: object) {
  return publishBrandChanges({ input: { fixes: [{ changes: [change] }] }, organizationId });
}

async function readLessons(goalId: string) {
  const { items } = await prisma.orm.public.Plan.where({ goalId })
    .select("id")
    .include("items", (itemsRows) =>
      itemsRows
        .where({ kind: "lesson" })
        .orderBy((itemsRow) => itemsRow.position.asc())
        .select("titleSnapshot"),
    )
    .firstOrThrow();

  return items.map((item) => item.titleSnapshot);
}

describe("a course the company wrote itself", () => {
  it("is studied whole by its team, from the first lesson, whatever changes in it later", async () => {
    const { chapterIds, courseId, organizationId } = await writtenCourse("team");
    const started = await startTeamCourse({ courseId, organizationId });

    expect(started).toMatchObject({ status: "created" });

    const goalId = "goal" in started ? started.goal.id : "";
    await prepareCourseGoalPlan({ goalId });

    await expect(readLessons(goalId)).resolves.toStrictEqual([
      "Get two initials",
      "Check the brakes",
      "Note the damage",
    ]);

    await expect(getPathOnboarding({ goalId })).resolves.toMatchObject({
      onboarding: { steps: expect.not.arrayContaining(["level", "placement"]) },
    });

    await publish(organizationId, { archive: true, id: chapterIds[1], model: "Chapter" });
    await refreshGoalPath({ goalId });

    await expect(readLessons(goalId)).resolves.toStrictEqual([
      "Get two initials",
      "Check the brakes",
    ]);
  });

  it("is a customer's whole plan, with no level of ours after it", async () => {
    const { courseId } = await writtenCourse("public");
    const customer = await userFixture();
    await signInAs(customer);

    const started = await startCoursePath({
      courseId,
      input: { level: "advanced", timeZone: "UTC" },
    });

    expect(started).toMatchObject({ status: "created" });

    const goalId = "goal" in started ? started.goal.id : "";
    await prepareCourseGoalPlan({ goalId });

    await expect(readLessons(goalId)).resolves.toStrictEqual([
      "Get two initials",
      "Check the brakes",
      "Note the damage",
    ]);

    const [goal, items] = await Promise.all([
      prisma.orm.public.Goal.where({ id: goalId }).firstOrThrow(),
      loadPathItems({ goalId }),
    ]);

    await expect(loadPlanCourse({ goal, items: items ?? [] })).resolves.toMatchObject({
      course: { levels: [], nextLevel: null },
    });
  });
});
