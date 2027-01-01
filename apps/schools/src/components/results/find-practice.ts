import "server-only";
import { getGivePracticePath } from "@/lib/school-paths";
import { getClass } from "@zoonk/core/schools/day/get-day";
import { listSkillsToGive } from "@zoonk/core/schools/work/get-to-give";

/** By class, where practice on one skill is given to its students who need it, for whoever may give work there. */
export async function findPractice({
  skillId,
  students,
  subjectKey,
}: {
  skillId: string;
  students: readonly { classId: string; className: string; personId: string }[];
  subjectKey: string;
}): Promise<Map<string, string>> {
  const classes = [...Map.groupBy(students, ({ classId }) => classId)];

  const paths = await Promise.all(
    classes.map(async ([classId, own]) => {
      const seen = await getClass({ classId });

      const classSubjectId =
        seen.status === "ready"
          ? seen.data.subjects.find(({ key, mayGiveWork }) => key === subjectKey && mayGiveWork)?.id
          : undefined;

      if (!classSubjectId) {
        return [];
      }

      const personIds = own.map(({ personId }) => personId);
      const given = await listSkillsToGive({ classSubjectId, personIds, skillIds: [skillId] });

      return given.map(
        () =>
          [
            own[0]?.className ?? "",
            getGivePracticePath({ classId, classSubjectId, personIds, skillId }),
          ] as const,
      );
    }),
  );

  return new Map(paths.flat());
}
