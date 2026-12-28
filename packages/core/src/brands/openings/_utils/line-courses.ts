import "server-only";
import { type TransactionClient, db } from "@zoonk/db";
import { LISTED_COURSE } from "../../academy/listed-course";

export type TeachingCourse = { id: string; skillIds: string[]; title: string };

/**
 * The courses on the company's page someone already has lessons of, with what they teach in every
 * language they're in. One nobody started yet has no lesson to teach anything with.
 */
export async function listTeachingCourses(
  organizationId: string,
  client: TransactionClient = db,
): Promise<TeachingCourse[]> {
  const courses = await client.query.courses.findMany({
    columns: { id: true, title: true },
    orderBy: { title: "asc" },
    where: { academyCourse: LISTED_COURSE, organizationId },
    with: {
      academyCourse: { columns: { originalId: true } },
      courseChapters: {
        columns: {},
        with: {
          chapter: {
            columns: {},
            with: {
              lessons: {
                columns: {},
                with: { lesson: { columns: {}, with: { skills: { columns: { skillId: true } } } } },
              },
            },
          },
        },
      },
    },
  });

  const read = courses.map(({ academyCourse, courseChapters, id, title }) => ({
    id,
    originalId: academyCourse?.originalId ?? null,
    skillIds: courseChapters.flatMap(({ chapter }) =>
      chapter.lessons.flatMap(({ lesson }) => lesson.skills.map(({ skillId }) => skillId)),
    ),
    title,
  }));

  return read
    .filter(({ originalId }) => originalId === null)
    .map(({ id, title }) => ({
      id,
      skillIds: [
        ...new Set(
          read
            .filter((course) => course.id === id || course.originalId === id)
            .flatMap(({ skillIds }) => skillIds),
        ),
      ],
      title,
    }))
    .filter(({ skillIds }) => skillIds.length > 0);
}

/** Which of them teach something a line is tied to. */
export function coursesTeaching({
  courses,
  skillIds,
}: {
  courses: readonly TeachingCourse[];
  skillIds: readonly string[];
}): TeachingCourse[] {
  const tied = new Set(skillIds);
  return courses.filter((course) => course.skillIds.some((id) => tied.has(id)));
}
