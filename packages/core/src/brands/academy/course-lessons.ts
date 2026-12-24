import { academyPlanSchema } from "./academy-plan";

const inOrder = "asc" as const;

/** The lessons a course has, to read beside the ones its page promised. */
export const COURSE_LESSONS_SELECT = {
  courseChapters: {
    orderBy: [{ level: inOrder }, { position: inOrder }],
    select: {
      chapter: {
        select: {
          lessons: {
            orderBy: { position: inOrder },
            select: { lesson: { select: { title: true } } },
          },
        },
      },
    },
  },
};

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
