import "server-only";
import { type TransactionClient, and, found, jsonAt } from "@zoonk/db";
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
  const plan = await tx.orm.public.Plan.where((row) =>
    and(
      row.goal.some((entry) => entry.userId.eq(userId)),
      row.goalId.eq(goalId),
    ),
  )
    .select("id", "settings")
    .first();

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

  await found(
    tx.orm.public.Plan.where({ id: plan.id }).updateAll({
      settings: {
        ...settings,
        lessonRedos: redos.map((redo) =>
          redo.id === match.id ? { ...redo, status: "done" as const } : redo,
        ),
      },
    }),
  );

  await tx.orm.public.StudySessionBlock.where((row, tools) =>
    and(
      row.id.neq(blockId),
      row.lessonId.eq(lessonId),
      jsonAt(tools, row.payload, ["lessonRedoId"]).eq(redoId),
      row.session.some((session) => and(session.goalId.eq(goalId), session.userId.eq(userId))),
      row.status.eq("active"),
    ),
  ).updateAndCount({ status: "skipped" });
}
