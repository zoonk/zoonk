import { asc, type tables } from "@zoonk/db";

/** The lessons a course has. */
export const COURSE_LESSONS_SELECT = {
  columns: {},
  with: {
    courseChapters: {
      columns: {},
      orderBy: (row: typeof tables.courseChapters) => [asc(row.level), asc(row.position)],
      with: {
        chapter: {
          columns: {},
          with: {
            lessons: {
              columns: {},
              orderBy: { position: "asc" },
              with: { lesson: { columns: { title: true } } },
            },
          },
        },
      },
    },
  },
} as const;

type CourseLessons = {
  courseChapters: { chapter: { lessons: { lesson: { title: string } }[] } }[];
};

/** Their titles, in order. */
export function listLessonTitles({ courseChapters }: CourseLessons): string[] {
  return courseChapters.flatMap(({ chapter }) => chapter.lessons.map(({ lesson }) => lesson.title));
}
