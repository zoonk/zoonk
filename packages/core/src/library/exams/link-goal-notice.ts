import "server-only";
import { type Goal, type Plan, type TransactionClient, eq, foundRow, tables } from "@zoonk/db";
import { saveNamedChoices } from "../../exams/choices/save-linked-choices";
import { refreshTestSummary } from "../../learner/placement/_utils/test-sitting";
import { examStructureSchema } from "./blueprint-contract";
import { readTestedLanguage } from "./blueprint-language";
import { type ExamReading } from "./exam-reading";
import { type Wording, toLearnerBlueprint } from "./words/learner-exam";

/**
 * Runs with the goal's plan and the notice locked. The learner's picks move to the notice's own
 * options, beside the ones their stated position or answers name. False when nothing changed.
 */
export async function linkGoalNotice(
  tx: TransactionClient,
  {
    goal,
    reading,
    wording,
  }: { goal: Goal & { plan: Plan | null }; reading: ExamReading; wording: Wording },
): Promise<boolean> {
  const read = await toLearnerBlueprint(
    { blueprint: reading, language: goal.language, wording },
    tx,
  );

  const tested = goal.kind === "exam" ? readTestedLanguage(reading.structure) : null;
  const targetLanguage = tested ?? goal.targetLanguage;
  const moving = goal.examBlueprintId !== reading.id;
  const linked = moving || goal.targetLanguage !== targetLanguage;

  if (linked) {
    foundRow(
      await tx
        .update(tables.goals)
        .set({ examBlueprintId: reading.id, targetLanguage })
        .where(eq(tables.goals.id, goal.id))
        .returning({ id: tables.goals.id }),
    );
  }

  const picked = await saveNamedChoices(tx, {
    goal,
    moving,
    structure: examStructureSchema.safeParse(read.structure).data,
  });

  if (linked || picked) {
    await refreshTestSummary({ goalId: goal.id, tx });
  }

  return linked || picked;
}
