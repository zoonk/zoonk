import "server-only";
import { getPathsPath } from "@/lib/learning-paths";
import { getClass } from "@zoonk/core/schools/day/get-day";

/** By class, where its students who need a skill get a path to it, for whoever may give work there. */
export async function listPaths({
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
        seen.status === "ready" && seen.data.hasLessons
          ? seen.data.subjects.find(({ key, mayGiveWork }) => key === subjectKey && mayGiveWork)?.id
          : undefined;

      const personIds = own.map(({ personId }) => personId);

      return classSubjectId
        ? [
            [
              own[0]?.className ?? "",
              getPathsPath({ classId, classSubjectId, personIds, skillId }),
            ] as const,
          ]
        : [];
    }),
  );

  return new Map(paths.flat());
}
