import "server-only";
import { isDeepStrictEqual } from "node:util";
import { type Goal, type Plan, type TransactionClient, eq, foundRow, sql, tables } from "@zoonk/db";
import { z } from "zod";
import { type ExamStructure } from "../../library/exams/blueprint-contract";
import {
  loadLearnerBlueprint,
  readLearnerExamStructure,
} from "../../library/exams/words/learner-exam";
import { renameSettingNames } from "../../library/exams/words/rename-named-values";
import { renameGraphNames } from "../../library/exams/words/rename-stored-names";
import { getPlanState } from "../../plans/_utils/plan-context";
import { applyPlanOperations } from "../../plans/path/plan-operations";
import { readExamPicks } from "./exam-choices";
import { linkedExamRenames } from "./exam-renames";
import { findNamedChoices } from "./named-exam-choices";

export async function saveNamedChoices(
  tx: TransactionClient,
  {
    goal,
    structure,
    moving,
  }: { goal: Goal & { plan: Plan | null }; structure: ExamStructure | undefined; moving: boolean },
): Promise<boolean> {
  const { plan } = goal;

  if (!plan || !structure || goal.kind !== "exam") {
    return false;
  }

  const picks = readExamPicks(plan.settings);

  const previous =
    moving &&
    goal.examBlueprintId &&
    (picks.examChoices.length > 0 || picks.examSubjects.length > 0)
      ? await loadLearnerBlueprint(
          { examBlueprintId: goal.examBlueprintId, language: goal.language },
          tx,
        )
      : null;

  const names = linkedExamRenames({
    after: structure,
    before: readLearnerExamStructure(previous),
    picks,
  });

  const settings = names.size > 0 ? renameSettingNames(plan.settings, names) : plan.settings;

  const graph =
    names.size > 0 ? renameGraphNames(plan.graph, { areas: names, topics: new Map() }) : plan.graph;

  const changedGraph = !isDeepStrictEqual(graph, plan.graph);
  const state = getPlanState({ goal, plan: { ...plan, settings: z.json().parse(settings) } });
  const named = findNamedChoices({ goal, picks: state.settings, structure });

  if (named.length === 0 && !changedGraph && isDeepStrictEqual(settings, plan.settings)) {
    return false;
  }

  const applied = applyPlanOperations({
    goalKind: goal.kind,
    operations: named.map((choice) => ({ kind: "setExamChoice" as const, ...choice })),
    state,
    today: new Date(),
  });

  if ("error" in applied) {
    return false;
  }

  foundRow(
    await tx
      .update(tables.plans)
      .set({
        settings:
          named.length > 0
            ? applied.state.settings
            : z.record(z.string(), z.json()).parse(settings),
        ...(changedGraph && { graph: z.record(z.string(), z.json()).parse(graph) }),
        ...(names.size > 0 && { version: sql`${tables.plans.version} + 1` }),
      })
      .where(eq(tables.plans.id, plan.id))
      .returning({ id: tables.plans.id }),
  );

  return true;
}
