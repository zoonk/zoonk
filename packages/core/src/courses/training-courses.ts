import "server-only";
import { type Filter, asc, db, getListedCourseWhere, matching, tables } from "@zoonk/db";
import { type CourseCategory, isValidCategory } from "@zoonk/utils/categories";
import { cacheLife, cacheTag } from "next/cache";
import { COURSE_LIST_CACHE_TAG } from "../cache/tags";
import { type LessonIcon } from "../library/icons/lesson-icon-contract";
import { loadLessonCovers } from "../library/lessons/lesson-covers";
import { CURRENT_STEPS } from "../library/lessons/lesson-versions";
import { MAIN_SUBJECT } from "./_utils/saved-subjects";

const OFFERED = {
  curriculumId: { isNull: true },
  format: "core",
  isTraining: true,
} satisfies Filter<"courses">;

type TrainingLesson = { id: string; minutes: number; picture: LessonIcon | null; title: string };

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

async function readCourses(where: Filter<"courses">): Promise<TrainingCourse[]> {
  const courses = await db.query.courses.findMany({
    columns: { id: true, language: true, stage: true, title: true },
    orderBy: (row) => [asc(row.title), asc(row.id)],
    where,
    with: {
      categories: MAIN_SUBJECT,
      courseChapters: {
        columns: {},
        orderBy: { position: "asc" },
        with: {
          chapter: {
            columns: { title: true },
            with: {
              lessons: {
                columns: {},
                orderBy: { position: "asc" },
                where: { lesson: { setAsideAt: { isNull: true } } },
                with: {
                  lesson: {
                    columns: {
                      contentStatus: true,
                      estimatedMinutes: true,
                      id: true,
                      stage: true,
                      title: true,
                    },
                    with: {
                      steps: {
                        columns: { id: true },
                        limit: 1,
                        orderBy: { id: "asc" },
                        where: CURRENT_STEPS,
                      },
                    },
                  },
                },
              },
            },
          },
        },
      },
    },
  });

  const covers = await loadLessonCovers({
    lessonIds: courses.flatMap(({ courseChapters }) =>
      courseChapters.flatMap(({ chapter }) => chapter.lessons.map(({ lesson }) => lesson.id)),
    ),
  });

  return courses.map(({ categories, courseChapters, stage, ...course }) => {
    const chapters = courseChapters.map(({ chapter: { lessons, title } }) => ({
      // One written for another age is never played in it (`loadCourseUnits`).
      lessons: lessons.flatMap(({ lesson }) => (lesson.stage === stage ? [lesson] : [])),
      title,
    }));

    const all = chapters.flatMap(({ lessons }) => lessons);

    const written = all.filter(
      ({ contentStatus, steps }) => contentStatus === "completed" && steps.length > 0,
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
            { id, minutes: estimatedMinutes, picture: covers.get(id)?.picture ?? null, title },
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

  return ids.length > 0
    ? readCourses({ curriculumId: { isNull: true }, id: { in: [...ids] } })
    : [];
}

/** One as it is now, read before a change to what somebody did of it. */
export async function loadCatalogCourse(
  id: string,
): Promise<(TrainingCourse & { isOffered: boolean }) | null> {
  const [[course], offered] = await Promise.all([
    readCourses({ curriculumId: { isNull: true }, id }),
    db.$count(tables.courses, matching.courses(getListedCourseWhere({ ...OFFERED, id }))),
  ]);

  return course ? { ...course, isOffered: offered > 0 && course.isWhole } : null;
}
