import { db, eq, matching, tables } from "@zoonk/db";
import { plannedSkills } from "@zoonk/testing/fixtures/goals";
import {
  courseChapterFixture,
  libraryChapterFixture,
} from "@zoonk/testing/fixtures/library-chapters";
import {
  chapterLessonFixture,
  libraryLessonFixture,
} from "@zoonk/testing/fixtures/library-lessons";
import { productFixture, productReleaseFixture } from "@zoonk/testing/fixtures/products";
import { describe, expect, it } from "vitest";
import { getCourseDetail } from "../../courses/get-course-detail";
import { changeChapterLessons } from "../../plans/change-chapter-lessons";
import { getGoalPath } from "../../plans/get-goal-plan";
import { signedInCourseGoal } from "../../view-models/_test-utils/course-goal";
import { getChapterView } from "../../view-models/chapter/get-chapter-view";
import { getPathChapterView } from "../../view-models/map/get-path-chapter-view";
import { getPathSyllabusView } from "../../view-models/syllabus/get-syllabus-view";
import { advanceCourseRelease } from "./release-advance";

async function setup(isPinned = false) {
  const { course, goal, organization, plan, skills } = await signedInCourseGoal({
    statuses: ["done"],
  });

  const product = await productFixture({ organizationId: organization.id });

  const [first, second] = await Promise.all(
    ["1", "2"].map((version) =>
      productReleaseFixture({
        name: `Studio ${version}`,
        productId: product.id,
        releasedAt: new Date(`202${version}-01-01`),
      }),
    ),
  );

  if (!first || !second) {
    throw new Error("Missing releases");
  }

  await db
    .update(tables.courses)
    .set({ isPinned, isPublished: true, productId: product.id, productReleaseId: first.id })
    .where(eq(tables.courses.id, course.id));

  const chapter = await libraryChapterFixture({
    homeCourseId: course.id,
    identityKey: `whats-new:${second.id}`,
    outlineStatus: "completed",
    title: "Export from the new panel",
  });

  const lesson = await libraryLessonFixture({ homeChapterId: chapter.id });

  await Promise.all([
    courseChapterFixture({ chapterId: chapter.id, courseId: course.id }),
    chapterLessonFixture({ chapterId: chapter.id, lessonId: lesson.id }),
  ]);

  return {
    chapter,
    courseId: course.id,
    first,
    goalId: goal.id,
    lesson,
    plan,
    product,
    second,
    skills,
  };
}

describe("a product course the learner already started", () => {
  it("offers a new chapter only once the course moves, without changing the learner's path", async () => {
    const { chapter, courseId, first, goalId, lesson, second } = await setup();
    const before = await getGoalPath(goalId);
    const chapterId = chapter.id;

    await expect(getChapterView({ chapterId, goalId })).resolves.toMatchObject({
      status: "notFound",
    });

    await advanceCourseRelease({
      comparison: null,
      courseId,
      fromReleaseId: first.id,
      toReleaseId: second.id,
    });

    const after = await getGoalPath(goalId);

    expect(after).toMatchObject({
      plan: {
        productCourses: [
          {
            chapters: [{ chapterId, title: chapter.title }],
            release: { isPinned: false, name: second.name },
          },
        ],
      },
    });

    if (before.status !== "ready" || after.status !== "ready") {
      throw new Error("Missing plan");
    }

    expect(after.plan.stages).toStrictEqual(before.plan.stages);

    await expect(getChapterView({ chapterId, goalId })).resolves.toMatchObject({
      chapter: {
        chapter: { position: 4 },
        lessons: [{ lessonId: lesson.id, plan: "notPlanned" }],
        testOut: { available: false },
      },
      status: "ready",
    });

    await expect(getCourseDetail({ courseId })).resolves.toMatchObject({
      release: { isPinned: false, name: second.name },
    });
  });

  it("lets a learner add the previewed lessons and undo after reopening the chapter on another client", async () => {
    const { chapter, courseId, goalId, lesson, plan, second } = await setup();
    const target = { chapterId: chapter.id, goalId };

    await db
      .update(tables.courses)
      .set({ productReleaseId: second.id })
      .where(eq(tables.courses.id, courseId));

    await db
      .update(tables.planItems)
      .set({ status: "done" })
      .where(eq(tables.planItems.planId, plan.id));

    await expect(getGoalPath(goalId)).resolves.toMatchObject({
      plan: { productCourses: [{ chapters: [{ chapterId: chapter.id }] }], state: "finished" },
    });

    const web = await getChapterView(target);
    const change = web.status === "ready" ? web.chapter.lessonChange : null;

    expect(change).toMatchObject({ count: 1, kind: "add", placement: "plan" });

    await expect(getPathChapterView(target)).resolves.toMatchObject({
      chapter: { chapter: { position: 4 }, lessonChange: change, testOut: { available: false } },
    });

    const saved = () =>
      db.$count(tables.planItems, matching.planItems({ lessonId: lesson.id, planId: plan.id }));

    await expect(saved()).resolves.toBe(0);

    const add = () => changeChapterLessons({ ...target, quote: change?.quote ?? "" });

    await expect(add()).resolves.toMatchObject({ status: "applied" });
    await expect(saved()).resolves.toBe(1);

    await expect(getGoalPath(goalId)).resolves.toMatchObject({
      plan: { productCourses: [{ chapters: [] }] },
    });

    const native = await getPathChapterView(target);
    const undo = native.status === "ready" ? native.chapter.lessonChange : null;

    expect(undo).toMatchObject({ kind: "undo" });

    await expect(
      changeChapterLessons({ ...target, quote: undo?.quote ?? "" }),
    ).resolves.toMatchObject({ status: "applied" });

    await expect(saved()).resolves.toBe(0);

    await expect(getGoalPath(goalId)).resolves.toMatchObject({
      plan: { productCourses: [{ chapters: [{ chapterId: chapter.id }] }] },
    });
  });

  it("keeps the release visible without offering a withdrawn lesson", async () => {
    const { chapter, courseId, goalId, lesson, second } = await setup();

    await Promise.all([
      db
        .update(tables.courses)
        .set({ productReleaseId: second.id })
        .where(eq(tables.courses.id, courseId)),
      db
        .update(tables.lessons)
        .set({ setAsideAt: new Date() })
        .where(eq(tables.lessons.id, lesson.id)),
    ]);

    await expect(getGoalPath(goalId)).resolves.toMatchObject({
      plan: { productCourses: [{ chapters: [], release: { name: second.name } }] },
    });

    await expect(getPathChapterView({ chapterId: chapter.id, goalId })).resolves.toMatchObject({
      status: "notFound",
    });
  });

  it("rejects a previously previewed chapter when its course is no longer followed", async () => {
    const { chapter, courseId, goalId, second } = await setup();
    const target = { chapterId: chapter.id, goalId };

    await db
      .update(tables.courses)
      .set({ productReleaseId: second.id })
      .where(eq(tables.courses.id, courseId));

    const preview = await getPathChapterView(target);
    const change = preview.status === "ready" ? preview.chapter.lessonChange : null;

    expect(change?.kind).toBe("add");

    await db.update(tables.goals).set({ primaryCourseId: null }).where(eq(tables.goals.id, goalId));

    await expect(getChapterView(target)).resolves.toMatchObject({ status: "notFound" });

    await expect(
      changeChapterLessons({ ...target, quote: change?.quote ?? "" }),
    ).resolves.toMatchObject({ status: "conflict" });
  });

  it("keeps the chapter discoverable through a mapped course after another release without a chapter", async () => {
    const { chapter, courseId, goalId, product, plan, skills } = await setup();

    const third = await productReleaseFixture({
      name: "Studio 3",
      productId: product.id,
      releasedAt: new Date("2023-01-01"),
    });

    await Promise.all([
      db.update(tables.goals).set({ primaryCourseId: null }).where(eq(tables.goals.id, goalId)),
      db
        .update(tables.courses)
        .set({ productReleaseId: third.id })
        .where(eq(tables.courses.id, courseId)),
      db
        .update(tables.plans)
        .set({
          graph: {
            skills: plannedSkills(
              skills.map((skill, index) => ({
                ...skill,
                area: index === 0 ? "Foundations" : "Charts",
                courseIds: index === 0 ? [] : [crypto.randomUUID(), courseId],
              })),
            ),
          },
        })
        .where(eq(tables.plans.id, plan.id)),
    ]);

    await expect(getGoalPath(goalId)).resolves.toMatchObject({
      plan: {
        productCourses: [
          { chapters: [{ chapterId: chapter.id }], courseId, release: { name: third.name } },
        ],
      },
    });

    const target = { chapterId: chapter.id, goalId };
    const preview = await getChapterView(target);
    const quote = preview.status === "ready" ? preview.chapter.lessonChange?.quote : null;

    expect(preview).toMatchObject({ chapter: { chapter: { position: 4 } } });

    await expect(changeChapterLessons({ ...target, quote: quote ?? "" })).resolves.toMatchObject({
      status: "applied",
    });

    const result = await getPathSyllabusView({ goalId });
    const subjects = result.status === "ready" ? result.syllabus.subjects : [];

    expect(subjects).toHaveLength(2);

    expect(subjects.find((subject) => subject.name === "Charts")?.chapters).toContainEqual(
      expect.objectContaining({ chapterId: chapter.id }),
    );

    await expect(getChapterView(target)).resolves.toMatchObject({
      chapter: { lessonChange: { kind: "undo" } },
    });
  });

  it("keeps a pinned course on the chosen release even when the product has moved on", async () => {
    const { chapter, courseId, first, goalId } = await setup(true);
    const release = { isPinned: true, name: first.name };

    await expect(getCourseDetail({ courseId })).resolves.toMatchObject({ release });

    await expect(getGoalPath(goalId)).resolves.toMatchObject({
      plan: { productCourses: [{ chapters: [], release }] },
    });

    await expect(getChapterView({ chapterId: chapter.id, goalId })).resolves.toMatchObject({
      status: "notFound",
    });
  });
});
