import { asc, type tables } from "@zoonk/db";
import { academyPlanSchema } from "./academy-plan";

/** The lessons a course has, to read beside the ones its page promised. */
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

/** The lessons a course has, so a name its company changed shows, or the ones it promises until then. */
export function listLessonTitles({ courseChapters }: CourseLessons, plan: unknown): string[] {
  const titles = courseChapters.flatMap(({ chapter }) =>
    chapter.lessons.map(({ lesson }) => lesson.title),
  );

  return titles.length > 0 ? titles : academyPlanSchema.parse(plan).map(({ title }) => title);
}
