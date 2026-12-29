import { generateCourseOutline } from "@zoonk/ai/tasks/curriculum/course-outline";
import { type CourseLevel, db } from "@zoonk/db";
import { courseFixture } from "@zoonk/testing/fixtures/courses";
import {
  courseChapterFixture,
  libraryChapterFixture,
} from "@zoonk/testing/fixtures/library-chapters";
import {
  chapterLessonFixture,
  libraryLessonFixture,
} from "@zoonk/testing/fixtures/library-lessons";
import { aiOrganizationFixture } from "@zoonk/testing/fixtures/orgs";
import { taskResult } from "@zoonk/testing/task-result";
import { describe, expect, it, vi } from "vitest";
import { FatalError } from "workflow";
import { start } from "workflow/api";
import { languageCourseRewriteWorkflow } from "./language-course-repair-workflow";

vi.mock("@zoonk/ai/tasks/curriculum/course-outline", async (importOriginal) => ({
  ...(await importOriginal<object>()),
  generateCourseOutline: vi.fn(),
}));

function outlined(title: string) {
  const lesson = {
    canDo: "Get by",
    description: "Why it matters",
    estimatedMinutes: 3,
    title: `${title} lesson`,
  };

  return {
    description: `What ${title} covers`,
    lessons: [
      { ...lesson, skills: [`${title} skill`] },
      { ...lesson, scene: true as const, skills: [], title: `${title} scene` },
    ],
    objectives: ["Get by"],
    skillKeys: [],
    title,
    tools: [],
  };
}

const TITLES = ["Greet", "Order", "Shop", "Ask the way", "Get help"];

/** Every band's outline, or a model that never answers for one of them. */
function mockOutlines(failing?: CourseLevel) {
  vi.mocked(generateCourseOutline)
    .mockClear()
    .mockImplementation(({ level }) =>
      level === failing
        ? Promise.reject(new FatalError("No model answered"))
        : Promise.resolve(
            taskResult({
              chapters: TITLES.map((title) => outlined(`${level} ${title}`)),
              uncoveredSkillKeys: [],
            }) as Awaited<ReturnType<typeof generateCourseOutline>>,
          ),
    );
}

async function oldCourse() {
  const { id: organizationId } = await aiOrganizationFixture();

  const course = await courseFixture({
    format: "language",
    isPublished: true,
    organizationId,
    outlineStatus: "completed",
    targetLanguage: "sr",
  });

  for (const level of ["beginner", "intermediate"] as const) {
    // oxlint-disable-next-line no-await-in-loop -- One band after the other.
    const [chapter, lesson] = await Promise.all([
      libraryChapterFixture({
        homeCourseId: course.id,
        targetLanguage: "sr",
        title: `Old ${level}`,
      }),
      libraryLessonFixture({ targetLanguage: "sr" }),
    ]);

    // oxlint-disable-next-line no-await-in-loop -- As above.
    await Promise.all([
      courseChapterFixture({ chapterId: chapter.id, courseId: course.id, level, position: 0 }),
      chapterLessonFixture({ chapterId: chapter.id, lessonId: lesson.id, position: 0 }),
    ]);
  }

  return course;
}

async function readTitles(courseId: string, level: CourseLevel): Promise<string[]> {
  const rows = await db.query.courseChapters.findMany({
    orderBy: { position: "asc" },
    where: { courseId, level },
    with: { chapter: { columns: { title: true } } },
  });

  return rows.map((row) => row.chapter.title);
}

describe(languageCourseRewriteWorkflow, () => {
  it("leaves a band it couldn't write as it was, and goes on with it when it runs again", async () => {
    const course = await oldCourse();
    const input = { courseId: course.id, levels: ["beginner", "intermediate"] as CourseLevel[] };

    mockOutlines("beginner");

    const first = await start(languageCourseRewriteWorkflow, [input]);

    await expect(first.returnValue).rejects.toThrow("No model answered");

    await expect(readTitles(course.id, "beginner")).resolves.toStrictEqual(["Old beginner"]);

    await expect(readTitles(course.id, "intermediate")).resolves.toStrictEqual(
      TITLES.map((title) => `intermediate ${title}`),
    );

    await expect(db.query.courses.findFirst({ where: { id: course.id } })).resolves.toMatchObject({
      outlineStatus: "completed",
    });

    mockOutlines();

    await (
      await start(languageCourseRewriteWorkflow, [input])
    ).returnValue;

    await expect(readTitles(course.id, "beginner")).resolves.toStrictEqual(
      TITLES.map((title) => `beginner ${title}`),
    );

    expect(generateCourseOutline).toHaveBeenCalledOnce();
  });
});
