import { type TransactionClient, asc } from "@zoonk/db";

const MIN_LESSONS = 2;

export type CourseGap = {
  /** The lesson that isn't there yet. Null when the course has too few. */
  lessonId: string | null;
  problem: string;
};

/**
 * What a course of the page holds, with what each lesson is in the page's other languages.
 *
 * copied-on-purpose: Admin reads a course's chapters too, for other columns.
 */
export function readOutline(db: TransactionClient, courseId: string) {
  return db.query.courseChapters.findMany({
    columns: {},
    orderBy: (row) => [asc(row.level), asc(row.position)],
    where: { courseId },
    with: {
      chapter: {
        columns: { id: true, title: true },
        with: {
          lessons: {
            columns: {},
            orderBy: { position: "asc" },
            with: {
              lesson: {
                columns: { contentStatus: true, id: true, title: true },
                with: {
                  translations: {
                    columns: { contentStatus: true, id: true, language: true },
                    orderBy: { id: "desc" },
                    where: {
                      chapters: {
                        chapter: { courses: { course: { archivedAt: { isNull: true } } } },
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
}

/** What keeps a course of the page from going live: the first lesson nobody wrote, in its order. */
export async function findCourseGap(
  db: TransactionClient,
  courseId: string,
): Promise<CourseGap | null> {
  const place = await db.query.academyCourses.findFirst({ where: { courseId } });
  const chapters = place ? await readOutline(db, place.originalId ?? courseId) : [];
  const lessons = chapters.flatMap(({ chapter }) => chapter.lessons.map(({ lesson }) => lesson));

  if (!place?.originalId) {
    const missing = lessons.find((lesson) => lesson.contentStatus !== "completed");

    if (missing) {
      return { lessonId: missing.id, problem: `"${missing.title}" isn't written yet.` };
    }

    return lessons.length < MIN_LESSONS
      ? { lessonId: null, problem: "A course has two lessons or more." }
      : null;
  }

  const { language } = place;

  // One the original doesn't show yet isn't missed in any language.
  const [missing] = lessons
    .filter((lesson) => lesson.contentStatus === "completed")
    .flatMap(({ title, translations }) => {
      const said = translations.find((row) => row.language === language);
      return said?.contentStatus === "completed" ? [] : [{ lessonId: said?.id ?? null, title }];
    });

  return missing
    ? {
        lessonId: missing.lessonId,
        problem: `"${missing.title}" isn't written in ${language} yet.`,
      }
    : null;
}
