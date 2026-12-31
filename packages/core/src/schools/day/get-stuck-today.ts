import "server-only";
import { type LessonIcon } from "../../library/icons/lesson-icon-contract";
import { getClassLearning } from "./get-class-learning";
import { getClass, getToday } from "./get-day";
import { type SeenClass } from "./see-class";

/** Students of a class somebody has today who missed the same thing, and nobody gave them practice since. */
export type StuckToday = {
  classId: string;
  className: string;
  classSubjectId: string;
  picture: LessonIcon | null;
  schoolId: string;
  skill: string;
  students: Pick<SeenClass["students"][number], "name" | "personId">[];
};

/** The largest group of each class of the day, in the day's order. The other days' are on the classes' own pages. */
export async function getStuckToday(): Promise<StuckToday[]> {
  "use cache: private";

  const today = await getToday();

  if (today.status !== "ready") {
    return [];
  }

  const withLessons = new Set(
    today.data.schools.filter(({ hasLessons }) => hasLessons).map(({ id }) => id),
  );

  const own = new Map(
    today.data.meetings.flatMap(({ classId, classSubjectId, schoolId }) =>
      classSubjectId && withLessons.has(schoolId)
        ? [[classSubjectId, { classId, classSubjectId, schoolId }] as const]
        : [],
    ),
  );

  const found = await Promise.all(
    [...own.values()].map(async ({ classId, classSubjectId, schoolId }): Promise<StuckToday[]> => {
      const learning = await getClassLearning({ classSubjectId });

      const [largest] = learning?.groups ?? [];

      if (!largest) {
        return [];
      }

      const seen = await getClass({ classId });
      const { personIds, skillId } = largest;
      const skill = learning?.skills.find(({ id }) => id === skillId);

      return seen.status === "ready" && skill
        ? [
            {
              classId,
              className: seen.data.name,
              classSubjectId,
              picture: skill.picture,
              schoolId,
              skill: skill.name,
              students: seen.data.students
                .filter(({ personId }) => personIds.includes(personId))
                .map(({ name, personId }) => ({ name, personId })),
            },
          ]
        : [];
    }),
  );

  return found.flat();
}
