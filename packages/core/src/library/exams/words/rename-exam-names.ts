import "server-only";
import { isDeepStrictEqual } from "node:util";
import { type TransactionClient } from "@zoonk/db";
import { getBaseLanguage } from "@zoonk/utils/languages";
import { z } from "zod";
import {
  type ExamRenames,
  renameGraphNames,
  renameResultName,
  renameSettingNames,
} from "./rename-stored-names";

type RenameInput = { examBlueprintId: string; language: string; names: ExamRenames };

const storedJson = z.record(z.string(), z.json());

async function renameSharedGraphs(
  tx: TransactionClient,
  { examBlueprintId, language, names }: RenameInput,
): Promise<void> {
  const graphs = await tx.examSkillGraph.findMany({
    select: { graph: true, id: true },
    where: { OR: [{ language }, { examBlueprint: { language }, language: null }], examBlueprintId },
  });

  for (const stored of graphs) {
    const graph = storedJson.parse(renameGraphNames(stored.graph, names));

    if (!isDeepStrictEqual(graph, stored.graph)) {
      // oxlint-disable-next-line no-await-in-loop -- One transaction's connection runs one query at a time.
      await tx.examSkillGraph.update({ data: { graph }, where: { id: stored.id } });
    }
  }
}

async function renamePlans(
  tx: TransactionClient,
  { examBlueprintId, language, names }: RenameInput,
): Promise<void> {
  const plans = await tx.plan.findMany({
    select: { graph: true, id: true, settings: true },
    where: { goal: { examBlueprintId, kind: "exam", language } },
  });

  for (const plan of plans) {
    const graph = storedJson.parse(renameGraphNames(plan.graph, names));
    const settings = storedJson.parse(renameSettingNames(plan.settings, names));

    if (!isDeepStrictEqual(graph, plan.graph) || !isDeepStrictEqual(settings, plan.settings)) {
      // oxlint-disable-next-line no-await-in-loop -- One transaction's connection runs one query at a time.
      await tx.plan.update({ data: { graph, settings }, where: { id: plan.id } });
    }
  }
}

async function renameResults(
  tx: TransactionClient,
  { examBlueprintId, language, names }: RenameInput,
): Promise<void> {
  const results = await tx.examResult.findMany({
    select: { examName: true, id: true },
    where: { examBlueprintId, goal: { language } },
  });

  for (const result of results) {
    const examName = renameResultName(result.examName, names);

    if (examName !== result.examName) {
      // oxlint-disable-next-line no-await-in-loop -- One transaction's connection runs one query at a time.
      await tx.examResult.update({ data: { examName }, where: { id: result.id } });
    }
  }
}

/**
 * Renames what was stored under an exam's names for the learners who read it in `language`: the
 * shared graph in that language, their plans' graphs and settings, and their results. Skills,
 * progress and picks stay the same rows under new names. The caller's transaction must already
 * hold the exam's plan-input lock, which marks those plans to be read again.
 */
export async function renameExamNames(
  tx: TransactionClient,
  { examBlueprintId, language, names }: RenameInput,
): Promise<void> {
  if (names.size === 0) {
    return;
  }

  const input = { examBlueprintId, language: getBaseLanguage(language), names };

  await renameSharedGraphs(tx, input);
  await renamePlans(tx, input);
  await renameResults(tx, input);
}
