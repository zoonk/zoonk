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
  { content, id, lessonId }: Pick<Step, "content" | "id" | "lessonId">,
): Promise<string | null> {
  const lesson = await db.query.lessons.findFirst({
    columns: { language: true },
    where: { id: lessonId },
    with: {
      steps: {
        orderBy: { position: "asc" },
        where: CURRENT_STEPS,
        with: { optionPictures: { columns: { mediaAssetId: true, optionId: true } } },
      },
    },
  });

  const steps = (lesson?.steps ?? []).map((row) => (row.id === id ? { ...row, content } : row));

  const problems = pageScreenProblems({ language: lesson?.language ?? "en", stepId: id, steps });

  return problems.length > 0 ? problems.join("\n") : null;
}
