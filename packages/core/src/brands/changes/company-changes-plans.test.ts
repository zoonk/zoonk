import { db, foundRow, matching, tables } from "@zoonk/db";
import { goalFixture } from "@zoonk/testing/fixtures/goals";
import { userFixture } from "@zoonk/testing/fixtures/users";
import { describe, expect, it } from "vitest";
import { signInAs } from "../../_test-utils/brand-member";
import { type CompanyWorld, companyWorld } from "../../_test-utils/company-world";
import { loadCourseOutline } from "../../goals/_utils/course-outline";
import { toCoursePlanGraph } from "../../goals/_utils/course-plan-graph";
import { createGoalPath } from "../../plans/create-goal-plan";
import { refreshGoalPath } from "../../plans/refresh-goal-path";
import { publishBrandChanges, undoBrandChanges } from "./publish-brand-changes";

/** Someone who finished the course's first lesson, on a plan from its outline or from a model. */
async function midCourse(world: CompanyWorld, from: "model" | "outline") {
  const user = await userFixture();

  const [course, chapters, goal] = await Promise.all([
    db.query.courses.findFirst({ where: { id: world.courseId } }).then(foundRow),
    loadCourseOutline({ courseId: world.courseId, userId: user.id }),
    goalFixture({ kind: "learn", primaryCourseId: world.courseId, userId: user.id }),
  ]);

  const { courseOutline, skills } = toCoursePlanGraph({ chapters, course, startChapterId: null });

  await createGoalPath({
    goalId: goal.id,
    graph:
      from === "outline"
        ? { courseOutline, skills }
        : { skills: skills.map(({ outlined: _outlined, ...skill }) => skill) },
  });

  await db
    .update(tables.planItems)
    .set({ completedAt: new Date(), status: "done" })
    .where(matching.planItems({ lessonId: world.lessonId, plan: { goalId: goal.id } }));

  return goal.id;
}

const TO_WRITE = "a lesson to write";

async function readPlan(goalId: string) {
  const plan = foundRow(
    await db.query.plans.findFirst({
      where: { goalId },
      with: { items: { orderBy: { position: "asc" }, where: { kind: "lesson" } } },
    }),
  );

  return plan.items.map((item) => item.lessonId ?? TO_WRITE);
}

type Outcome = {
  change: (world: CompanyWorld) => object;
  leaves: (world: CompanyWorld) => string[];
};

const lesson = { description: "Agree on a date before the work starts.", title: "Due dates" };

const CHANGES: Record<string, Outcome> = {
  "adds a chapter": {
    change: ({ courseId }) => ({
      create: { courseId, description: "What to send.", lessons: [lesson], title: "Reminders" },
      model: "Chapter",
    }),
    leaves: () => [],
  },
  "adds a lesson": {
    change: ({ chapterId }) => ({ create: { chapterId, ...lesson }, model: "Lesson" }),
    leaves: () => [],
  },
  "archives a chapter": {
    change: ({ otherChapterId }) => ({ archive: true, id: otherChapterId, model: "Chapter" }),
    leaves: ({ otherChapterLessonId }) => [otherChapterLessonId],
  },
  "archives a lesson": {
    change: ({ otherLessonId }) => ({ archive: true, id: otherLessonId, model: "Lesson" }),
    leaves: ({ otherLessonId }) => [otherLessonId],
  },
  "moves a chapter": {
    change: ({ chapterId, courseId, otherChapterId }) => ({
      id: courseId,
      model: "Course",
      setChapters: [otherChapterId, chapterId].map((id) => ({
        area: null,
        chapterId: id,
        level: "beginner",
      })),
    }),
    leaves: () => [],
  },
  "moves a lesson": {
    change: ({ chapterId, lessonId, otherLessonId }) => ({
      id: chapterId,
      model: "Chapter",
      setLessons: [otherLessonId, lessonId],
    }),
    leaves: () => [],
  },
  "takes a chapter out of its course": {
    change: ({ chapterId, courseId }) => ({
      id: courseId,
      model: "Course",
      setChapters: [{ area: null, chapterId, level: "beginner" }],
    }),
    leaves: ({ otherChapterLessonId }) => [otherChapterLessonId],
  },
};

const CASES = (["outline", "model"] as const).flatMap((from) =>
  Object.entries(CHANGES).map(([name, outcome]) => ({ from, name, ...outcome })),
);

describe("a company's change while someone is midway through its course", () => {
  it.each(CASES)("$name, on a plan from the $from", async ({ change, from, leaves }) => {
    const world = await companyWorld();
    const goalId = await midCourse(world, from);
    await signInAs(world.owner);
    const { organizationId } = world;
    const before = await readPlan(goalId);

    const published = await publishBrandChanges({
      input: { fixes: [{ changes: [change(world)] }] },
      organizationId,
    });

    expect(published).toMatchObject({ fixes: [{ status: "applied" }], status: "published" });

    await refreshGoalPath({ goalId });
    const gone = leaves(world);

    await expect(readPlan(goalId)).resolves.toStrictEqual(
      before.filter((id) => !gone.includes(id)),
    );

    const batchId = "batchId" in published ? published.batchId : "";
    await undoBrandChanges({ input: { batchId }, organizationId });
    await refreshGoalPath({ goalId });
    const undone = await readPlan(goalId);

    expect(undone.toSorted()).toStrictEqual(before.toSorted());
  });
});
