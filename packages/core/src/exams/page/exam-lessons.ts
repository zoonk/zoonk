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

/** One of the exam's subjects: its course, and the topics in it the exam asks most. */
type SubjectCourse = { heaviestSkillIds: string[]; id: string };

/** What everyone sits comes before an option's, in the order the plans open them. */
function listGraphCourses(stored: unknown): SubjectCourse[] {
  const graph = parsePlanGraph(stored);

  const skills = [
    ...graph.skills.toSorted((first, second) => first.round - second.round),
    ...(graph.optionSkills ?? []),
  ];

  return [...new Set(skills.flatMap((skill) => skill.courseIds ?? []))].map((id) => {
    const own = skills.filter((skill) => skill.courseIds?.includes(id));
    const most = Math.max(...own.map(({ weight }) => weight ?? 0));

    return {
      heaviestSkillIds: own
        .filter(({ weight }) => (weight ?? 0) === most)
        .map(({ skillId }) => skillId),
      id,
    };
  });
}

/** The subject courses of the exam's plans. The ones most of its jobs, phases or papers share come first. */
export async function listSubjectCourses({
  language,
  readingIds,
}: {
  language: string;
  readingIds: readonly string[];
}): Promise<SubjectCourse[]> {
  const graphs = await Promise.all(
    readingIds.map((examBlueprintId) => findExamSkillGraph({ examBlueprintId, language })),
  );

  const byCourse = Map.groupBy(
    graphs.flatMap((stored) => listGraphCourses(stored?.graph)),
    ({ id }) => id,
  );

  return [...byCourse]
    .toSorted(([, first], [, second]) => second.length - first.length)
    .map(([id, plans]) => ({
      heaviestSkillIds: [...new Set(plans.flatMap((plan) => plan.heaviestSkillIds))],
      id,
    }));
}

/** Each course's first public lesson, or its first on one of these topics. */
async function findFirstLessons({
  courseIds,
  skillIds,
}: {
  courseIds: readonly string[];
  skillIds?: readonly string[];
}): Promise<Map<string, ExamPageLesson>> {
  const lesson = {
    visibility: "public" as const,
    ...(skillIds && { skills: { skillId: { in: [...skillIds] } } }),
  };

  const courses = await db.query.courses.findMany({
    columns: { id: true, slug: true },
    where: { id: { in: [...courseIds] }, isPublished: true, visibility: "public" },
    with: {
      courseChapters: {
        columns: {},
        limit: 1,
        orderBy: (row) => [asc(row.level), asc(row.position)],
        where: { chapter: { lessons: { lesson }, visibility: "public" } },
        with: {
          chapter: {
            columns: { slug: true, title: true },
            with: {
              lessons: {
                columns: {},
                limit: 1,
                orderBy: { position: "asc" },
                where: { lesson },
                with: { lesson: { columns: LESSON_LINK_COLUMNS } },
              },
            },
          },
        },
      },
      organization: { columns: { slug: true } },
    },
  });

  return new Map(
    courses.flatMap((course) => {
      const chapter = course.courseChapters[0]?.chapter;
      const first = chapter?.lessons[0]?.lesson;

      return course.organization && chapter && first
        ? [
            [
              course.id,
              {
                brandSlug: course.organization.slug,
                chapterSlug: chapter.slug,
                chapterTitle: chapter.title,
                courseSlug: course.slug,
                id: first.id,
                minutes: getDefaultLessonMinutes(first),
                slug: first.slug,
                title: first.title,
              },
            ] as const,
          ]
        : [];
    }),
  );
}

/**
 * Internal: a lesson from each of these subjects, read fresh: the first on what the exam asks most,
 * since a subject's course opens with basics that say nothing of the exam, or else its first.
 */
export async function listSubjectLessons(
  courses: readonly SubjectCourse[],
): Promise<ExamPageLesson[]> {
  const courseIds = courses.map(({ id }) => id);
  const skillIds = courses.flatMap(({ heaviestSkillIds }) => heaviestSkillIds);

  const [asked, first] = await Promise.all([
    findFirstLessons({ courseIds, skillIds }),
    findFirstLessons({ courseIds }),
  ]);

  return courseIds.flatMap((id) => asked.get(id) ?? first.get(id) ?? []).slice(0, MAX_LESSONS);
}
