import "server-only";
import { type TransactionClient, eq, foundRow, jsonAt, matching, tables } from "@zoonk/db";
import { parsePlanSettings } from "../path/plan-state";
import { readLessonRedos } from "./lesson-redos";

/** The caller holds the learner's plan locks before taking the block lock. */
export async function settleLessonRedo(
  tx: TransactionClient,
  {
    blockId,
    goalId,
    lessonId,
    redoId,
    userId,
  }: {
    blockId: string;
    goalId: string;
    lessonId: string;
    localDate: Date;
    redoId: string;
    userId: string;
  },
): Promise<void> {
  const plan = await tx.query.plans.findFirst({
    columns: { id: true, settings: true },
    where: { goal: { userId }, goalId },
  });

  if (!plan) {
    return;
  }

  const settings = parsePlanSettings(plan.settings);
  const redos = readLessonRedos(settings);

  const match = redos.find(
    (redo) => redo.id === redoId && redo.lessonId === lessonId && redo.status === "pending",
  );

  if (!match) {
    return;
  }

  foundRow(
    await tx
      .update(tables.plans)
      .set({
        settings: {
          ...settings,
          lessonRedos: redos.map((redo) =>
            redo.id === match.id ? { ...redo, status: "done" as const } : redo,
          ),
        },
      })
      .where(eq(tables.plans.id, plan.id))
      .returning({ id: tables.plans.id }),
  );

  await tx
    .update(tables.studySessionBlocks)
    .set({ status: "skipped" })
    .where(
      matching.studySessionBlocks({
        RAW: (row) => jsonAt(row.payload, ["lessonRedoId"]).eq(redoId),
        id: { ne: blockId },
        lessonId,
        session: { goalId, userId },
        status: "active",
      }),
    );
}
