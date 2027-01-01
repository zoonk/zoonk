import "server-only";
import { asc, db } from "@zoonk/db";
import { uniqueBy } from "@zoonk/utils/unique-by";
import { LESSON_LINK_COLUMNS } from "../../library/courses/course-chapters";
import { findExamSkillGraph } from "../../library/curriculum/exam-skill-graph";
import { getDefaultLessonMinutes } from "../../library/lessons/lesson-minutes";
import { listReadingPlans, planOptions, planShared } from "../../page-requests/page-openings";
import { type PathItem } from "../../plans/path/path-item";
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

/** The courses that teach the exam's subjects, in any of its jobs, phases or papers. */
export async function listSubjectCourseIds({
  language,
  readingIds,
}: {
  language: string;
  readingIds: readonly string[];
}): Promise<string[]> {
  const graphs = await Promise.all(
    readingIds.map((examBlueprintId) => findExamSkillGraph({ examBlueprintId, language })),
  );

  const skills = graphs.flatMap((stored) => {
    const graph = parsePlanGraph(stored?.graph);
    return [...graph.skills, ...(graph.optionSkills ?? [])];
  });

  return [...new Set(skills.flatMap((skill) => skill.courseIds ?? []))];
}

type Course = Parameters<typeof listReadingPlans>[0]["course"];

async function findPlaces({
  chapterIds,
  courseIds,
}: {
  chapterIds: readonly string[];
  courseIds: readonly string[];
}) {
  const places = await db.query.courseChapters.findMany({
    columns: { chapterId: true, courseId: true },
    orderBy: (row) => [asc(row.createdAt), asc(row.courseId)],
    where: {
      chapter: { visibility: "public" },
      chapterId: { in: [...chapterIds] },
      course: { isPublished: true, visibility: "public" },
      courseId: { in: [...courseIds] },
    },
    with: {
      chapter: { columns: { homeCourseId: true, slug: true, title: true } },
      course: { columns: { slug: true }, with: { organization: { columns: { slug: true } } } },
    },
  });

  return new Map(
    [...Map.groupBy(places, (place) => place.chapterId)].flatMap(([chapterId, own]) => {
      const place = own.find((each) => each.courseId === each.chapter.homeCourseId) ?? own[0];
      return place ? [[chapterId, place] as const] : [];
    }),
  );
}

type Places = Awaited<ReturnType<typeof findPlaces>>;
type Opening = { lessonId: string; place: NonNullable<ReturnType<Places["get"]>> };

/** The first lesson of each course in these plans, the courses most of them share first. */
function openCourses({
  places,
  plans,
}: {
  places: Places;
  plans: readonly (readonly PathItem[])[];
}): Opening[] {
  const openings = plans.flatMap((lessons) =>
    uniqueBy(
      lessons.flatMap(({ chapterId, lessonId }) => {
        const place = places.get(chapterId ?? "");
        return place && lessonId ? [{ lessonId, place }] : [];
      }),
      ({ place }) => place.courseId,
    ),
  );

  return [...Map.groupBy(openings, ({ place }) => place.courseId).values()]
    .toSorted((first, second) => second.length - first.length)
    .flatMap((own) => own.slice(0, 1));
}

/**
 * Internal: the lesson each subject opens with in the exam's own plans, read fresh. A subject's
 * course can start long before what the exam asks, so its first lesson never stands in for it. What
 * everyone sits comes before an option's.
 */
export async function listSubjectLessons({
  course,
  courseIds,
  examId,
}: {
  course: Course;
  courseIds: readonly string[];
  examId: string;
}): Promise<ExamPageLesson[]> {
  const plans = await listReadingPlans({ course, examId });

  const [shared, options] = await Promise.all([
    Promise.all(plans.map((plan) => planShared(plan))),
    Promise.all(plans.map((plan) => planOptions(plan))).then((each) => each.flat()),
  ]);

  const chapterIds = new Set(
    [...shared, ...options].flat().flatMap((item) => item.chapterId ?? []),
  );

  const places = await findPlaces({ chapterIds: [...chapterIds], courseIds });

  const openings = uniqueBy(
    [shared, options].flatMap((each) => openCourses({ places, plans: each })),
    ({ place }) => place.courseId,
  ).slice(0, MAX_LESSONS);

  const lessons = await db.query.lessons.findMany({
    columns: LESSON_LINK_COLUMNS,
    where: { id: { in: openings.map(({ lessonId }) => lessonId) }, visibility: "public" },
  });

  return openings.flatMap(({ lessonId, place: { chapter, course: home } }) => {
    const lesson = lessons.find(({ id }) => id === lessonId);

    return lesson && home.organization
      ? [
          {
            brandSlug: home.organization.slug,
            chapterSlug: chapter.slug,
            chapterTitle: chapter.title,
            courseSlug: home.slug,
            id: lesson.id,
            minutes: getDefaultLessonMinutes(lesson),
            slug: lesson.slug,
            title: lesson.title,
          },
        ]
      : [];
  });
}
