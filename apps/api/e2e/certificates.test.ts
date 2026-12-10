import { expect, test } from "@zoonk/e2e/fixtures";
import { certificateFixture } from "@zoonk/testing/fixtures/certificates";
import { courseFixture } from "@zoonk/testing/fixtures/courses";
import { goalFixture, planFixture } from "@zoonk/testing/fixtures/goals";
import {
  courseChapterFixture,
  libraryChapterFixture,
} from "@zoonk/testing/fixtures/library-chapters";
import {
  chapterLessonFixture,
  libraryLessonFixture,
} from "@zoonk/testing/fixtures/library-lessons";
import {
  certificateListResponseSchema,
  goalCertificatesResponseSchema,
} from "../src/lib/openapi/schemas/certificates";
import { createAuthenticatedApiContext } from "./helpers/auth";
import { readBody } from "./helpers/response";

test.describe("Certificates API", () => {
  let baseURL: string;

  test.beforeAll(() => {
    baseURL = process.env.E2E_BASE_URL ?? "";
  });

  test("keeps a locked certificate its owner's: no public page, no links, views still work", async () => {
    const { apiContext, user } = await createAuthenticatedApiContext({
      baseURL,
      prefix: "certificate-locked",
    });

    const certificate = await certificateFixture({ issuedAt: null, userId: user.id });

    const [list, view] = await Promise.all([
      apiContext.get("/v1/me/certificates"),
      apiContext.post(`/v1/me/certificates/${certificate.code}/views`),
    ]);

    expect(view.status()).toBe(204);

    await expect(
      readBody({ response: list, schema: certificateListResponseSchema }),
    ).resolves.toMatchObject({
      certificates: [
        { code: certificate.code, imageUrls: null, linkedInUrl: null, locked: true, url: null },
      ],
    });

    await apiContext.dispose();
  });

  test("claims a finished level for the goal and returns the goal's certificates", async () => {
    const { apiContext, user } = await createAuthenticatedApiContext({
      baseURL,
      prefix: "certificate-claim",
    });

    const [course, chapter, lesson] = await Promise.all([
      courseFixture({ isPublished: true, title: "Robotics", visibility: "public" }),
      libraryChapterFixture({ title: "Sensors" }),
      libraryLessonFixture(),
    ]);

    await Promise.all([
      courseChapterFixture({ chapterId: chapter.id, courseId: course.id, level: "beginner" }),
      chapterLessonFixture({ chapterId: chapter.id, lessonId: lesson.id }),
    ]);

    const [goal, unfinished] = await Promise.all([
      goalFixture({ primaryCourseId: course.id, userId: user.id }),
      goalFixture({ userId: user.id }),
    ]);

    const finished = { completedAt: new Date("2026-10-20T12:00:00Z"), status: "done" } as const;

    await Promise.all([
      planFixture({
        goalId: goal.id,
        items: [
          { ...finished, chapterId: chapter.id, lessonId: lesson.id },
          { ...finished, kind: "boss" },
        ],
      }),
      planFixture({ goalId: unfinished.id, items: [{}] }),
    ]);

    const [claimed, notFinished] = await Promise.all([
      apiContext.post(`/v1/goals/${goal.id}/certificates`),
      apiContext.post(`/v1/goals/${unfinished.id}/certificates`),
    ]);

    await expect(
      readBody({ response: claimed, schema: goalCertificatesResponseSchema }),
    ).resolves.toMatchObject({
      certificates: [
        {
          completedOn: "2026-10-20",
          courseLevel: "beginner",
          locked: true,
          title: "Robotics",
          url: null,
        },
      ],
    });

    expect(notFinished.status()).toBe(409);

    await expect(notFinished.json()).resolves.toMatchObject({
      error: { code: "COURSE_NOT_FINISHED" },
    });

    await apiContext.dispose();
  });
});
