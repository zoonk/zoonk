import "server-only";
import { type PublishedAlphabetLesson } from "@zoonk/ai/tasks/language/alphabet-lesson";
import { type TransactionClient, eq, foundRow, tables } from "@zoonk/db";
import { type LibraryProvenance } from "../../_utils/library-rows";
import { toStepData } from "../../lessons/_utils/step-data";
import { startLessonVersion } from "../../lessons/lesson-versions";
import { STEP_CONTRACT_VERSION } from "../../steps/contract/step-contract";
import { type AlphabetStepToSave } from "./alphabet-lesson-steps";

/** Plans read a lesson's title, so callers lock its plan sources first. */
export async function saveAlphabetVersion(
  tx: TransactionClient,
  {
    lesson,
    lessonId,
    steps,
  }: {
    lesson: PublishedAlphabetLesson;
    lessonId: string;
    steps: readonly (AlphabetStepToSave & { provenance: LibraryProvenance })[];
  },
): Promise<number> {
  foundRow(
    await tx
      .update(tables.lessons)
      .set({
        canDo: lesson.canDo,
        description: lesson.description,
        summary: { ideas: lesson.summary.map((text) => ({ text })) },
        title: lesson.title,
      })
      .where(eq(tables.lessons.id, lessonId))
      .returning({ id: tables.lessons.id }),
  );

  const version = await startLessonVersion(tx, lessonId);

  if (steps.length > 0) {
    await tx
      .insert(tables.steps)
      .values(
        steps.map((step, position) => ({
          ...toStepData({
            content: step.content,
            contractVersion: STEP_CONTRACT_VERSION,
            kind: step.kind,
            position,
            provenance: step.provenance,
          }),
          lessonId,
          position,
          version,
        })),
      );
  }

  return version;
}
