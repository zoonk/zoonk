import { randomUUID } from "node:crypto";
import { request } from "@playwright/test";
import { closeDatabase, db, eq, matching, tables } from "@zoonk/db";
import { expect, test } from "@zoonk/e2e/fixtures";
import { courseFixture } from "@zoonk/testing/fixtures/courses";
import { goalFixture } from "@zoonk/testing/fixtures/goals";
import {
  courseBandsFixture,
  courseChapterFixture,
  libraryChapterFixture,
} from "@zoonk/testing/fixtures/library-chapters";
import {
  chapterLessonFixture,
  lessonSkillFixture,
  libraryLessonFixture,
} from "@zoonk/testing/fixtures/library-lessons";
import { skillFixture } from "@zoonk/testing/fixtures/skills";
import { userFixture } from "@zoonk/testing/fixtures/users";
import { goalStartResponseSchema } from "../src/lib/openapi/schemas/goals";
import { createAuthenticatedApiContext } from "./helpers/auth";
import { readBody } from "./helpers/response";

async function createOutlinedCourse({
  everyBand = false,
  lessonsPerChapter = 2,
}: { everyBand?: boolean; lessonsPerChapter?: number } = {}) {
  const course = await courseFixture({
    isPublished: true,
    title: `Robotics ${randomUUID()}`,
    visibility: "public",
  });

  const chapters = await Promise.all(
    ["What robots are made of", "How robots decide"].map(async (title, position) => {
      const chapter = await libraryChapterFixture({ title });
      await courseChapterFixture({ chapterId: chapter.id, courseId: course.id, position });
      return chapter;
    }),
  );

  if (everyBand) {
    await courseBandsFixture({ courseId: course.id, levels: ["intermediate", "advanced"] });
  }

  await Promise.all(
    chapters.flatMap((chapter, chapterIndex) =>
      Array.from({ length: lessonsPerChapter }, (_, position) => position).map(async (position) => {
        const [lesson, skill] = await Promise.all([
          libraryLessonFixture({ estimatedMinutes: 3, homeChapterId: chapter.id }),
          skillFixture({ name: `Skill ${chapterIndex + 1}.${position + 1}` }),
        ]);

        await Promise.all([
          chapterLessonFixture({ chapterId: chapter.id, lessonId: lesson.id, position }),
          lessonSkillFixture({ lessonId: lesson.id, skillId: skill.id }),
        ]);
      }),
    ),
  );

  return { chapters, course };
}

test.describe("Course goals API", () => {
  let baseURL: string;

  test.beforeAll(() => {
    baseURL = process.env.E2E_BASE_URL ?? "";
  });

  test.afterAll(async () => {
    await closeDatabase();
  });

  test("needs a session", async () => {
    const [anonymous, { course }] = await Promise.all([
      request.newContext({ baseURL }),
      createOutlinedCourse(),
    ]);

    const response = await anonymous.post(`/v1/courses/${course.id}/goals`, { data: {} });

    expect(response.status()).toBe(401);

    await anonymous.dispose();
  });

  test("starts a course as a goal, queues its plan, and gives the same goal back after", async () => {
    const [{ apiContext, user }, { course }] = await Promise.all([
      createAuthenticatedApiContext({ baseURL, prefix: "course-goal" }),
      createOutlinedCourse({ everyBand: true }),
    ]);

    const { goal: created } = await readBody({
      response: await apiContext.post(`/v1/courses/${course.id}/goals`, {
        data: { timeZone: "America/Sao_Paulo" },
      }),
      schema: goalStartResponseSchema,
      status: 201,
    });

    expect(created).toMatchObject({
      details: { courseStart: { chapterId: null } },
      examDate: null,
      kind: "learn",
      plan: { ready: false },
      primaryCourseId: course.id,
    });

    const { goal: again } = await readBody({
      response: await apiContext.post(`/v1/courses/${course.id}/goals`, { data: {} }),
      schema: goalStartResponseSchema,
    });

    expect(again.id).toBe(created.id);
    await expect(db.$count(tables.goals, eq(tables.goals.userId, user.id))).resolves.toBe(1);

    await apiContext.dispose();
  });

  test("starts the plan at a chapter of the course", async () => {
    const [{ apiContext }, { chapters, course }, other] = await Promise.all([
      createAuthenticatedApiContext({ baseURL, prefix: "course-chapter" }),
      createOutlinedCourse(),
      createOutlinedCourse(),
    ]);

    const [, second] = chapters;

    const foreign = await apiContext.post(`/v1/courses/${course.id}/goals`, {
      data: { chapterId: other.chapters[0]?.id },
    });

    expect(foreign.status()).toBe(404);

    const { goal: started } = await readBody({
      response: await apiContext.post(`/v1/courses/${course.id}/goals`, {
        data: { chapterId: second?.id },
      }),
      schema: goalStartResponseSchema,
      status: 201,
    });

    expect(started.details).toStrictEqual({ courseStart: { chapterId: second?.id } });

    await apiContext.dispose();
  });

  test("hides courses the learner can't start and keeps the goal limits", async () => {
    const [{ apiContext, user }, { course }, owner] = await Promise.all([
      createAuthenticatedApiContext({ baseURL, prefix: "course-limits" }),
      createOutlinedCourse(),
      userFixture(),
    ]);

    const [privateCourse, publishedPrivateCourse] = await Promise.all([
      courseFixture({ userId: owner.id, visibility: "private" }),
      courseFixture({ isPublished: true, userId: owner.id, visibility: "private" }),
    ]);

    const [hidden, publishedHidden, unknown, invalid] = await Promise.all([
      apiContext.post(`/v1/courses/${privateCourse.id}/goals`, { data: {} }),
      apiContext.post(`/v1/courses/${publishedPrivateCourse.id}/goals`, {
        data: { level: "basic" },
      }),
      apiContext.post(`/v1/courses/${randomUUID()}/goals`, { data: {} }),
      apiContext.post(`/v1/courses/${course.id}/goals`, { data: { dailyMinutes: 1 } }),
    ]);

    expect([
      hidden.status(),
      publishedHidden.status(),
      unknown.status(),
      invalid.status(),
    ]).toStrictEqual([404, 404, 404, 400]);

    const unknownBody = await unknown.json();

    await expect(hidden.json()).resolves.toStrictEqual(unknownBody);
    await expect(publishedHidden.json()).resolves.toStrictEqual(unknownBody);
    await expect(db.$count(tables.goals, eq(tables.goals.userId, user.id))).resolves.toBe(0);

    await expect(
      db.$count(tables.plans, matching.plans({ goal: { userId: user.id } })),
    ).resolves.toBe(0);

    await Promise.all([
      goalFixture({ userId: user.id }),
      goalFixture({ userId: user.id }),
      goalFixture({ userId: user.id }),
    ]);

    const refused = await apiContext.post(`/v1/courses/${course.id}/goals`, { data: {} });

    expect(refused.status()).toBe(429);
    await expect(refused.json()).resolves.toMatchObject({ error: { code: "GOAL_LIMIT_REACHED" } });

    await apiContext.dispose();
  });
});
