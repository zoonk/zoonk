import "server-only";
import { asc, db } from "@zoonk/db";
import { uniqueBy } from "@zoonk/utils/unique-by";
import { LESSON_LINK_COLUMNS } from "../../library/courses/course-chapters";
import { getDefaultLessonMinutes } from "../../library/lessons/lesson-minutes";
import { type ReadingPlan, planOptions, planShared } from "../../page-requests/page-openings";
import { type PathItem } from "../../plans/path/path-item";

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
export function listSubjectCourseIds(readings: readonly ReadingPlan[]): string[] {
  const skills = readings.flatMap(({ graph }) => [...graph.skills, ...(graph.optionSkills ?? [])]);
  return [...new Set(skills.flatMap((skill) => skill.courseIds ?? []))];
}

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
async function openCourses({
  courseIds,
  plans,
}: {
  courseIds: readonly string[];
  plans: readonly { lessons: readonly PathItem[] }[];
}): Promise<Opening[]> {
  const chapterIds = plans.flatMap(({ lessons }) =>
    lessons.flatMap((item) => item.chapterId ?? []),
  );

  const places = await findPlaces({ chapterIds: [...new Set(chapterIds)], courseIds });

  const openings = plans.flatMap(({ lessons }) =>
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
 * course can start long before what the exam asks, so its first lesson never stands in for it.
 */
export async function listSubjectLessons(
  readings: readonly ReadingPlan[],
): Promise<ExamPageLesson[]> {
  const courseIds = listSubjectCourseIds(readings);
  const everyone = await Promise.all(readings.map((reading) => planShared(reading)));
  const shared = await openCourses({ courseIds, plans: everyone });

  const options =
    shared.length < MAX_LESSONS
      ? await Promise.all(readings.map((reading) => planOptions(reading)))
      : [];

  const openings = uniqueBy(
    [...shared, ...(await openCourses({ courseIds, plans: options.flat() }))],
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
