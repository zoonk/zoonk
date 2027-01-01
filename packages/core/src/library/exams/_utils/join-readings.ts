import "server-only";
import { type TransactionClient, eq, sql, tables } from "@zoonk/db";
import { oweGoalCurriculumRebuild } from "../../../goals/goal-rebuild-follow-up";
import { lockSourceBlueprint } from "../../../plans/_utils/plan-source-publication";
import { parsePlanGraph } from "../../../plans/path/plan-state";
import { type ExamReading } from "../exam-reading";
import { linkGoalNotice } from "../link-goal-notice";

type Readings = { from: ExamReading; into: ExamReading };

/** What people did with a notice stays with the one that takes its place. */
async function moveRecords(tx: TransactionClient, { from, into }: Readings): Promise<void> {
  const move = { examBlueprintId: into.id };

  await Promise.all([
    tx.update(tables.items).set(move).where(eq(tables.items.examBlueprintId, from.id)),
    tx.update(tables.itemSets).set(move).where(eq(tables.itemSets.examBlueprintId, from.id)),
    tx.update(tables.mockExams).set(move).where(eq(tables.mockExams.examBlueprintId, from.id)),
    tx.update(tables.examResults).set(move).where(eq(tables.examResults.examBlueprintId, from.id)),
    tx
      .update(tables.anonymousMockAnswers)
      .set(move)
      .where(eq(tables.anonymousMockAnswers.examBlueprintId, from.id)),
    tx
      .update(tables.anonymousExamResults)
      .set(move)
      .where(eq(tables.anonymousExamResults.examBlueprintId, from.id)),
    tx
      .update(tables.sourceChangeNotices)
      .set(move)
      .where(eq(tables.sourceChangeNotices.examBlueprintId, from.id)),
    // A cutoff or a weight the other already has for the same target and year stays the other's.
    ...["target_cutoffs", "exam_course_weights"].map((table) =>
      tx.execute(sql`
        UPDATE ${sql.identifier(table)} moved SET exam_blueprint_id = ${into.id}::uuid
        WHERE moved.exam_blueprint_id = ${from.id}::uuid AND NOT EXISTS (
          SELECT 1 FROM ${sql.identifier(table)} kept
          WHERE kept.exam_blueprint_id = ${into.id}::uuid
            AND kept.target_key = moved.target_key AND kept.year = moved.year)`),
    ),
  ]);
}

/**
 * Two readings of one job, phase or paper become `into`. The other's learners study it from now on:
 * their picks go to its options, and their plans are built again from it with what they finished.
 * Runs with those plans and the exam locked.
 */
export async function joinReadings(tx: TransactionClient, { from, into }: Readings): Promise<void> {
  await lockSourceBlueprint(tx, from.id);
  await lockSourceBlueprint(tx, into.id);

  const goals = await tx.query.goals.findMany({
    orderBy: { id: "asc" },
    where: { examBlueprintId: from.id },
    with: { plan: true },
  });

  for (const goal of goals) {
    // oxlint-disable-next-line no-await-in-loop -- One transaction's connection runs one query at a time.
    await linkGoalNotice(tx, { goal, reading: into, wording: "read" });

    if (parsePlanGraph(goal.plan?.graph).skills.length > 0) {
      // oxlint-disable-next-line no-await-in-loop -- One transaction's connection runs one query at a time.
      await oweGoalCurriculumRebuild({ admitted: true, db: tx, goal });
    }
  }

  await moveRecords(tx, { from, into });
  await tx.delete(tables.examBlueprints).where(eq(tables.examBlueprints.id, from.id));
}
