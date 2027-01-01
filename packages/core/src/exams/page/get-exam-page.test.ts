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
import { examSkillGraphFixture } from "@zoonk/testing/fixtures/skills";
import { examBlueprintFixture } from "@zoonk/testing/fixtures/sources";
import { describe, expect, it } from "vitest";
import { blueprintStructure, subject } from "../../library/exams/_test-utils/exam-structure";
import { planLibraryFixture } from "../../plans/_test-utils/plan-library";
import { listExamPageLessons } from "./get-exam-page";

/** Each subject's course starts with a chapter of basics the exam never asks. */
async function examFixture(
  subjects: { job?: boolean; name: string }[],
  { language = "en" }: { language?: string } = {},
) {
  const { id: organizationId } = await aiOrganizationFixture();

  const library = await planLibraryFixture({
    chapterPerSkill: true,
    skills: subjects.map(({ name }) => ({ area: name, lessons: 2 })),
  });

  const courses = await Promise.all(
    library.chapters.map(async (chapter) => {
      const [course, basics, lesson] = await Promise.all([
        courseFixture({ isPublished: true, organizationId, visibility: "public" }),
        libraryChapterFixture(),
        libraryLessonFixture(),
      ]);

      await Promise.all([
        chapterLessonFixture({ chapterId: basics.id, lessonId: lesson.id, position: 0 }),
        courseChapterFixture({ chapterId: basics.id, courseId: course.id, position: 0 }),
        courseChapterFixture({ chapterId: chapter.id, courseId: course.id, position: 1 }),
      ]);

      return course;
    }),
  );

  const blueprint = await examBlueprintFixture({
    language: "en",
    structure: blueprintStructure({
      subjects: subjects.map(({ job, name }) =>
        subject(name, { questions: 10, ...(job && { choiceGroup: "Job" }) }),
      ),
    }),
  });

  const graph = {
    ...library.graph,
    skills: library.graph.skills.map((skill, index) => ({
      ...skill,
      courseIds: [courses[index]?.id ?? ""],
    })),
  };

  const [page] = await Promise.all([
    courseFixture({ examId: blueprint.examId, format: "exam", language, visibility: "public" }),
    examSkillGraphFixture({ blueprint, graph, language }),
  ]);

  return { openings: [0, 2, 4].map((index) => library.lessons[index]?.id), page };
}

describe(listExamPageLessons, () => {
  it("opens each subject on what the exam asks, never on its course's own start, and lists what only some jobs sit last", async () => {
    const { openings, page } = await examFixture([
      { job: true, name: "Auditing" },
      { job: true, name: "Statistics" },
      { name: "Writing" },
    ]);

    const [auditing, statistics, writing] = openings;
    const lessons = await listExamPageLessons(page);

    expect(lessons.map(({ id }) => id)).toStrictEqual([writing, auditing, statistics]);
  });

  it("still lists them while the notice has words nobody put in the page's language", async () => {
    const { openings, page } = await examFixture([{ name: "Writing" }], { language: "pt" });
    const lessons = await listExamPageLessons(page);

    expect(lessons.map(({ id }) => id)).toStrictEqual([openings[0]]);
  });
});
