import "server-only";
import { getGivePracticePath } from "@/lib/school-paths";
import { getClass } from "@zoonk/core/schools/day/get-day";
import { listSkillsToGive } from "@zoonk/core/schools/work/get-to-give";

export type GivePath = ReturnType<typeof getGivePracticePath>;

type Learning = { key: string; toLearn: readonly { id: string }[] };

/** Where practice on each skill is given to this student, for whoever teaches it and may. */
export async function listGivePaths({
  classId,
  personId,
  subjects,
}: {
  classId: string;
  personId: string;
  subjects: readonly Learning[];
}): Promise<Map<string, GivePath>> {
  const seen = await getClass({ classId });

  if (seen.status !== "ready") {
    return new Map();
  }

  const paths = await Promise.all(
    subjects.map(async ({ key, toLearn }) => {
      const classSubjectId = seen.data.subjects.find(
        (subject) => subject.key === key && subject.mayGiveWork,
      )?.id;

      if (!classSubjectId || toLearn.length === 0) {
        return [];
      }

      const skillIds = await listSkillsToGive({
        classSubjectId,
        personIds: [personId],
        skillIds: toLearn.map(({ id }) => id),
      });

      return skillIds.map(
        (skillId) =>
          [
            skillId,
            getGivePracticePath({ classId, classSubjectId, personIds: [personId], skillId }),
          ] as const,
      );
    }),
  );

  return new Map(paths.flat());
}
