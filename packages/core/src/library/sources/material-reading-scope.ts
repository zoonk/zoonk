import "server-only";
import { and, prisma } from "@zoonk/db";
import { findCourseMaterialGoalIds, findLessonMaterialGoalIds } from "./goal-material";

export type MaterialReadingScope =
  | { kind: "course"; courseId: string }
  | { kind: "goal"; goalId: string }
  | { kind: "lesson"; lessonId: string }
  | { kind: "sources"; sourceIds: string[] };

async function findGoalIds(scope: Exclude<MaterialReadingScope, { kind: "sources" }>) {
  switch (scope.kind) {
    case "course": {
      const course = await prisma.orm.public.Course.where({ id: scope.courseId })
        .select("id", "userId", "visibility")
        .first();

      return course ? findCourseMaterialGoalIds(course) : [];
    }
    case "goal":
      return [scope.goalId];
    case "lesson":
      return findLessonMaterialGoalIds(scope.lessonId);
    default:
      return scope satisfies never;
  }
}

/** The workflow's target or the caller's source IDs have already been authorized. */
export async function findOwedMaterialSourceIds(scope: MaterialReadingScope): Promise<string[]> {
  if (scope.kind === "sources" && scope.sourceIds.length === 0) {
    return [];
  }

  const goalIds = scope.kind === "sources" ? [] : await findGoalIds(scope);

  const sources = await prisma.orm.public.Source.where({ readState: "owed" })
    .where((source) =>
      scope.kind === "sources"
        ? source.id.in(scope.sourceIds)
        : source.goalSources.some((link) => and(link.goalId.in(goalIds), link.origin.eq("upload"))),
    )
    .select("id")
    .all();

  return sources.map(({ id }) => id);
}
