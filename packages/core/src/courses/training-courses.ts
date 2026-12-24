import "server-only";
import { type CourseWhereInput, getListedCourseWhere, prisma } from "@zoonk/db";
import { type CourseCategory, isValidCategory } from "@zoonk/utils/categories";
import { cacheLife, cacheTag } from "next/cache";
import { COURSE_LIST_CACHE_TAG } from "../cache/tags";
import { CURRENT_STEPS } from "../library/lessons/lesson-versions";

const OFFERED = { curriculumId: null, format: "core", isTraining: true } as const;

type TrainingLesson = { id: string; minutes: number; title: string };

export type TrainingCourse = {
  category: CourseCategory | null;
  id: string;
  /** A lesson nobody wrote yet would end the course early, so it waits for all of them. */
  isWhole: boolean;
  language: string;
  lessons: TrainingLesson[];
  title: string;
  topics: string[];
};

async function readCourses(where: CourseWhereInput): Promise<TrainingCourse[]> {
  const courses = await prisma.course.findMany({
    orderBy: { title: "asc" },
    select: {
      categories: { orderBy: { createdAt: "asc" }, select: { category: true }, take: 1 },
      courseChapters: {
        orderBy: { position: "asc" },
        select: {
          chapter: {
            select: {
              lessons: {
                orderBy: { position: "asc" },
                select: {
                  lesson: {
                    select: {
                      _count: { select: { steps: { where: CURRENT_STEPS } } },
                      contentStatus: true,
                      estimatedMinutes: true,
                      id: true,
                      stage: true,
                      title: true,
                    },
                  },
                },
                where: { lesson: { setAsideAt: null } },
              },
              title: true,
            },
          },
        },
      },
      id: true,
      language: true,
      stage: true,
      title: true,
    },
    where,
  });

  return courses.map(({ categories, courseChapters, stage, ...course }) => {
    const chapters = courseChapters.map(({ chapter: { lessons, title } }) => ({
      // One written for another age is never played in it (`loadCourseUnits`).
      lessons: lessons.flatMap(({ lesson }) => (lesson.stage === stage ? [lesson] : [])),
      title,
    }));

    const all = chapters.flatMap(({ lessons }) => lessons);

    const written = all.filter(
      ({ _count, contentStatus }) => contentStatus === "completed" && _count.steps > 0,
    );

    const category = categories[0]?.category;

    return {
      ...course,
      category: isValidCategory(category) ? category : null,
      isWhole:
        chapters.length > 0 &&
        chapters.every(({ lessons }) => lessons.length > 0) &&
        written.length === all.length,
      // A lesson two chapters hold is one lesson to do.
      lessons: [
        ...new Map(
          written.map(({ estimatedMinutes, id, title }) => [
            id,
            { id, minutes: estimatedMinutes, title },
          ]),
        ).values(),
      ],
      topics: chapters.map(({ title }) => title),
    };
  });
}

/** The courses our team offers to teachers in one language, once every lesson of them is written. */
export async function listTrainingCourses(language: string): Promise<TrainingCourse[]> {
  "use cache";
  cacheLife("catalog");
  cacheTag(COURSE_LIST_CACHE_TAG);

  const courses = await readCourses(getListedCourseWhere({ ...OFFERED, language }));
  return courses.filter(({ isWhole }) => isWhole);
}

/** Some of them by id, offered or not anymore: whoever began one goes on to its end. */
export async function listTrainingCoursesById(ids: string[]): Promise<TrainingCourse[]> {
  "use cache";
  cacheLife("catalog");
  cacheTag(COURSE_LIST_CACHE_TAG);

  return ids.length > 0 ? readCourses({ curriculumId: null, id: { in: ids } }) : [];
}

/** One as it is now, read before a change to what somebody did of it. */
export async function loadCatalogCourse(
  id: string,
): Promise<(TrainingCourse & { isOffered: boolean }) | null> {
  const [[course], offered] = await Promise.all([
    readCourses({ curriculumId: null, id }),
    prisma.course.count({ where: getListedCourseWhere({ ...OFFERED, id }) }),
  ]);

  return course ? { ...course, isOffered: offered > 0 && course.isWhole } : null;
}
