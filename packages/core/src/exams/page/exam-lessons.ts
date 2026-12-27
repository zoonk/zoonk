import "server-only";
import { asc, db } from "@zoonk/db";
import { LESSON_LINK_COLUMNS } from "../../library/courses/course-chapters";
import { findExamSkillGraph } from "../../library/curriculum/exam-skill-graph";
import { getDefaultLessonMinutes } from "../../library/lessons/lesson-minutes";
import { parsePlanGraph } from "../../plans/path/plan-state";

const MAX_LESSONS = 6;

export type ExamPageLesson = {
  brandSlug: string;
  chapterSlug: string;
  chapterTitle: string;
  courseSlug: string;
  id: string;
  minutes: number;
  slug: string;
  title: string;
};

/** The subject courses everyone sits come first, in the order the exam's plans open them. */
export async function listSubjectCourseIds(key: { examBlueprintId: string; language: string }) {
  const stored = await findExamSkillGraph(key);
  const graph = parsePlanGraph(stored?.graph);

  const skills = [
    ...graph.skills.toSorted((first, second) => first.round - second.round),
    ...(graph.optionSkills ?? []),
  ];

  return [...new Set(skills.flatMap((skill) => skill.courseIds ?? []))];
}

/** Internal: a lesson from each of these subject courses, read fresh. */
export async function listSubjectLessons(courseIds: readonly string[]): Promise<ExamPageLesson[]> {
  const courses = await db.query.courses.findMany({
    columns: { id: true, slug: true },
    where: { id: { in: [...courseIds] }, isPublished: true, visibility: "public" },
    with: {
      courseChapters: {
        columns: {},
        limit: 1,
        orderBy: (row) => [asc(row.level), asc(row.position)],
        where: { chapter: { lessons: { lesson: { visibility: "public" } }, visibility: "public" } },
        with: {
          chapter: {
            columns: { slug: true, title: true },
            with: {
              lessons: {
                columns: {},
                limit: 1,
                orderBy: { position: "asc" },
                where: { lesson: { visibility: "public" } },
                with: { lesson: { columns: LESSON_LINK_COLUMNS } },
              },
            },
          },
        },
      },
      organization: { columns: { slug: true } },
    },
  });

  return courseIds
    .flatMap((id) => {
      const course = courses.find((item) => item.id === id);
      const chapter = course?.courseChapters[0]?.chapter;
      const lesson = chapter?.lessons[0]?.lesson;

      return course?.organization && chapter && lesson
        ? [
            {
              brandSlug: course.organization.slug,
              chapterSlug: chapter.slug,
              chapterTitle: chapter.title,
              courseSlug: course.slug,
              id: lesson.id,
              minutes: getDefaultLessonMinutes(lesson),
              slug: lesson.slug,
              title: lesson.title,
            },
          ]
        : [];
    })
    .slice(0, MAX_LESSONS);
}

/** Internal: how the exam's subjects open, read fresh for the run that just wrote them. */
export async function findExamLessons(key: {
  examBlueprintId: string;
  language: string;
}): Promise<ExamPageLesson[]> {
  return listSubjectLessons(await listSubjectCourseIds(key));
}
