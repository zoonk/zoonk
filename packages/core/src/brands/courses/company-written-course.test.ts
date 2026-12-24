import { type BrandSite, getOpenCourseWhere, prisma } from "@zoonk/db";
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
async function writtenCourse(audience: "public" | "team", state: BrandSite["state"] = "ready") {
  const { organizationId, owner } = await companyWorld();
  await prisma.brandSite.update({ data: { state }, where: { organizationId } });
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

  const course = await prisma.course.findFirstOrThrow({
    include: { courseChapters: { orderBy: { position: "asc" } } },
    where: { organizationId, title: "Loaner bikes" },
  });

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
  const { items } = await prisma.plan.findUniqueOrThrow({
    select: {
      items: {
        orderBy: { position: "asc" },
        select: { titleSnapshot: true },
        where: { kind: "lesson" },
      },
    },
    where: { goalId },
  });

  return items.map((item) => item.titleSnapshot);
}

describe("a course the company wrote itself", () => {
  it("is nowhere on zoonk.com while its company's academy is only for its team", async () => {
    const [live, waiting] = [await writtenCourse("public"), await writtenCourse("public", "draft")];

    const open = await prisma.course.findMany({
      select: { id: true },
      where: getOpenCourseWhere({ id: { in: [live.courseId, waiting.courseId] } }),
    });

    expect(open).toStrictEqual([{ id: live.courseId }]);

    await signInAs(await userFixture());

    await expect(
      startCoursePath({ courseId: waiting.courseId, input: { timeZone: "UTC" } }),
    ).resolves.toMatchObject({ status: "notFound" });
  });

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
      prisma.goal.findUniqueOrThrow({ where: { id: goalId } }),
      loadPathItems({ goalId }),
    ]);

    await expect(loadPlanCourse({ goal, items: items ?? [] })).resolves.toMatchObject({
      course: { levels: [], nextLevel: null },
    });
  });
});
