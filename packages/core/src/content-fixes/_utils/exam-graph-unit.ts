import "server-only";
import { type TransactionClient, foundRow } from "@zoonk/db";
import { oweFollowUps } from "../../follow-ups/owe-follow-ups";
import { type PlanGraph, parsePlanGraph } from "../../plans/path/plan-state";
import { type StoredChange } from "../contract";
import { type FixContext } from "../handlers/fix-handler";
import { findFixApprover } from "./fix-approver";

function graphSkillIds(graph: PlanGraph): string[] {
  return [...graph.skills, ...(graph.optionSkills ?? []), ...(graph.extraSkills ?? [])].map(
    (skill) => skill.skillId,
  );
}

function readGraph(value: unknown): PlanGraph {
  return parsePlanGraph(
    value && typeof value === "object" && "graph" in value ? value.graph : undefined,
  );
}

function listRemovedSkills(changes: readonly StoredChange[]): string[] {
  const removed = changes.flatMap((change) =>
    change.model === "ExamSkillGraph" && "fields" in change
      ? change.fields.flatMap((field) => {
          const kept = new Set(graphSkillIds(readGraph(field.after)));
          return graphSkillIds(readGraph(field.before)).filter((id) => !kept.has(id));
        })
      : [],
  );

  return [...new Set(removed)];
}

/**
 * An approved exam graph correction reaches the exam's active plans at once rather than at the
 * next daily check: the repair adds what it adds for a notice, and the skills the correction
 * removed leave every plan that didn't add them on its learner's request.
 */
export async function oweExamGraphPlanRepair(
  tx: TransactionClient,
  {
    changes,
    context,
    graphId,
  }: { changes: readonly StoredChange[]; context: FixContext; graphId: string },
): Promise<void> {
  const { examBlueprintId } = foundRow(
    await tx.query.examSkillGraphs.findFirst({
      columns: { examBlueprintId: true },
      where: { id: graphId },
    }),
  );

  const { userId } = await findFixApprover(tx, context.fixId);

  await oweFollowUps({
    db: tx,
    followUps: [
      {
        input: {
          examBlueprintId,
          fixId: context.fixId,
          removedSkillIds: listRemovedSkills(changes),
        },
        kind: "repairExamGraphPlans",
      },
    ],
    userId,
  });
}
