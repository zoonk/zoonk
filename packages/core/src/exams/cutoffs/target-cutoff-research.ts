import "server-only";
import { type TargetCutoffFinding } from "@zoonk/ai/tasks/research/find-target-cutoff";
import { db, tables } from "@zoonk/db";
import { WITH_EXAM, toExamReading } from "../../library/exams/exam-reading";
import { requireExamWording } from "../../library/exams/words/exam-publication";
import { lockSourceBlueprint } from "../../plans/_utils/plan-source-publication";
import { formatExamName } from "../exam-name";
import { type CutoffTarget, getCutoffTarget } from "./cutoff-target";

export type TargetCutoffLookup = CutoffTarget & {
  exam: string;
  examBlueprintId: string;
  year: number;
};

/** Internal workflow bridge: the goal must come from the research run that linked its notice. */
export async function findTargetCutoffLookup({
  goalId,
  year,
}: {
  goalId: string;
  year: number;
}): Promise<TargetCutoffLookup | null> {
  const goal = await db.query.goals.findFirst({
    columns: { details: true, kind: true },
    where: { id: goalId },
    with: { examBlueprint: { with: WITH_EXAM } },
  });

  const blueprint = goal?.examBlueprint && toExamReading(goal.examBlueprint);

  if (goal?.kind !== "exam" || !blueprint || blueprint.ownerId) {
    return null;
  }

  const target = getCutoffTarget({ details: goal.details, role: blueprint.role });

  if (!target) {
    return null;
  }

  const done = await db.query.targetCutoffs.findFirst({
    columns: { id: true },
    where: { examBlueprintId: blueprint.id, targetKey: target.key, year },
  });

  return done
    ? null
    : { ...target, exam: formatExamName(blueprint), examBlueprintId: blueprint.id, year };
}

/** Internal workflow bridge: the lookup must come from `findTargetCutoffLookup`. */
export async function recordTargetCutoff({
  deferred,
  finding,
  lookup,
  provenance,
}: {
  deferred?: string[];
  finding: TargetCutoffFinding;
  lookup: TargetCutoffLookup;
  provenance: { model: string; promptVersion: string; runId: string };
}): Promise<void> {
  await db.transaction(async (tx) => {
    await lockSourceBlueprint(tx, lookup.examBlueprintId);

    if (finding.status === "found") {
      await requireExamWording(tx, lookup.examBlueprintId, {
        captions: [finding.edition, finding.quota, finding.source?.title].flatMap((text) =>
          text ? [{ kind: "cutoffCaption", text }] : [],
        ),
        deferred,
      });
    }

    await tx
      .insert(tables.targetCutoffs)
      .values({
        edition: finding.edition,
        examBlueprintId: lookup.examBlueprintId,
        maxScore: finding.maxScore,
        model: provenance.model,
        promptVersion: provenance.promptVersion,
        quota: finding.quota,
        runId: provenance.runId,
        score: finding.score,
        sourceTitle: finding.source?.title ?? null,
        sourceUrl: finding.source?.url ?? null,
        status: finding.status,
        targetKey: lookup.key,
        year: lookup.year,
      })
      .onConflictDoNothing();
  });
}
