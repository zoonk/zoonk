import { type AcademyCourseKind, type Step, type TransactionClient } from "@zoonk/db";
import { findPageKind } from "../../brands/lessons/_utils/page-kind";
import { CURRENT_STEPS } from "../../library/lessons/lesson-versions";
import { type FixScope } from "../_utils/fix-scope";
import { pageScreenProblems } from "./lesson-screens/page-rules";

export async function findLessonPage(
  db: TransactionClient,
  { lessonId, scope }: { lessonId: string; scope: FixScope },
): Promise<AcademyCourseKind | null> {
  return scope.kind === "company"
    ? findPageKind(db, { courseChapters: { chapter: { lessons: { lessonId } } } })
    : null;
}

export async function pageScreenProblem(
  db: TransactionClient,
  {
    content,
    page,
    step: { kind, lessonId, position },
  }: {
    content: unknown;
    page: AcademyCourseKind;
    step: Pick<Step, "kind" | "lessonId" | "position">;
  },
): Promise<string | null> {
  const last = await db.query.steps.findFirst({
    columns: { position: true },
    orderBy: { position: "desc" },
    where: { lessonId, ...CURRENT_STEPS },
  });

  const problems = pageScreenProblems(
    { content, kind },
    { index: position, isLast: position === last?.position, page, path: "content" },
  );

  return problems.length > 0 ? problems.join("\n") : null;
}
