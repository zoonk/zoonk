import { db, foundRow } from "@zoonk/db";
import { describe, expect, it } from "vitest";
import { signInAs } from "../../_test-utils/brand-member";
import { companyWorld } from "../../_test-utils/company-world";
import { prepareCourseGoalPlan } from "../../goals/prepare-course-goal-plan";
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
async function writtenCourse() {
  const { organizationId, owner } = await companyWorld();
  await signInAs(owner);

  const published = await publish(organizationId, {
    create: {
      audience: "team",
      chapters: CHAPTERS,
      description: "Lend bikes the way we do.",
      language: "en",
      title: "Loaner bikes",
    },
    model: "Course",
  });

  expect(published).toMatchObject({ fixes: [{ status: "applied" }], status: "published" });

  const course = foundRow(
    await db.query.courses.findFirst({
      where: { organizationId, title: "Loaner bikes" },
      with: { courseChapters: { orderBy: { position: "asc" } } },
    }),
  );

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
  const { items } = foundRow(
    await db.query.plans.findFirst({
      columns: {},
      where: { goalId },
      with: {
        items: {
          columns: { titleSnapshot: true },
          orderBy: { position: "asc" },
          where: { kind: "lesson" },
        },
      },
    }),
  );

  return items.map((item) => item.titleSnapshot);
}

describe("a course the company wrote itself", () => {
  it("is studied whole by its team, from the first lesson, whatever changes in it later", async () => {
    const { chapterIds, courseId, organizationId } = await writtenCourse();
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
});
