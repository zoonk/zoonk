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
  renameWritingNames,
} from "./rename-stored-names";

type RenameInput = {
  examBlueprintId: string;
  goalId?: string;
  language: string;
  names: ExamRenames;
  shared?: boolean;
};

const storedJson = z.record(z.string(), z.json());

function inLanguage(language: string) {
  return [
    { language: { equals: language, mode: "insensitive" as const } },
    { language: { mode: "insensitive" as const, startsWith: `${language}-` } },
    { language: { mode: "insensitive" as const, startsWith: `${language}\\_` } },
  ];
}

async function renameSharedGraphs(
  tx: TransactionClient,
  { examBlueprintId, language, names }: RenameInput,
): Promise<void> {
  const graphs = await tx.examSkillGraph.findMany({
    select: { graph: true, id: true },
    where: {
      OR: [
        ...inLanguage(language),
        { examBlueprint: { OR: inLanguage(language) }, language: null },
      ],
      examBlueprintId,
    },
  });

  for (const stored of graphs) {
    const graph = renameGraphNames(stored.graph, names);

    if (!isDeepStrictEqual(graph, stored.graph)) {
      // oxlint-disable-next-line no-await-in-loop -- One transaction's connection runs one query at a time.
      await tx.examSkillGraph.update({
        data: { graph: storedJson.parse(graph) },
        where: { id: stored.id },
      });
    }
  }
}

async function renamePlans(
  tx: TransactionClient,
  { examBlueprintId, goalId, language, names }: RenameInput,
): Promise<void> {
  const plans = await tx.plan.findMany({
    select: { graph: true, id: true, settings: true },
    where: { goal: { OR: inLanguage(language), examBlueprintId }, ...(goalId && { goalId }) },
  });

  for (const plan of plans) {
    const graph = renameGraphNames(plan.graph, names);
    const settings = renameSettingNames(plan.settings, names);

    if (!isDeepStrictEqual(graph, plan.graph) || !isDeepStrictEqual(settings, plan.settings)) {
      // oxlint-disable-next-line no-await-in-loop -- One transaction's connection runs one query at a time.
      await tx.plan.update({
        data: {
          ...(!isDeepStrictEqual(graph, plan.graph) && { graph: storedJson.parse(graph) }),
          ...(!isDeepStrictEqual(settings, plan.settings) && {
            settings: storedJson.parse(settings),
          }),
        },
        where: { id: plan.id },
      });
    }
  }
}

async function renameResults(
  tx: TransactionClient,
  { examBlueprintId, goalId, language, names }: RenameInput,
): Promise<void> {
  const results = await tx.examResult.findMany({
    select: { examName: true, id: true },
    where: { examBlueprintId, goal: { OR: inLanguage(language) }, ...(goalId && { goalId }) },
  });

  for (const result of results) {
    const examName = renameResultName(result.examName, names);

    if (examName !== result.examName) {
      // oxlint-disable-next-line no-await-in-loop -- One transaction's connection runs one query at a time.
      await tx.examResult.update({ data: { examName }, where: { id: result.id } });
    }
  }
}

async function renameWritingItems(
  tx: TransactionClient,
  { examBlueprintId, language, names }: RenameInput,
): Promise<void> {
  const items = await tx.item.findMany({
    select: { content: true, id: true },
    where: { OR: inLanguage(language), examBlueprintId, format: "essay" },
  });

  for (const item of items) {
    const content = renameWritingNames(item.content, names);

    if (!isDeepStrictEqual(content, item.content)) {
      // oxlint-disable-next-line no-await-in-loop -- One transaction's connection runs one query at a time.
      await tx.item.update({
        data: { content: storedJson.parse(content) },
        where: { id: item.id },
      });
    }
  }
}

/**
 * Renames what was stored under an exam's names for the learners who read it in `language`: the
 * shared graph and writing items, their plans' graphs and settings, and their results. Skills,
 * progress and picks stay the same rows under new names. The caller's transaction must already
 * hold the exam's plan-input lock, which marks those plans to be read again.
 */
export async function renameExamNames(
  tx: TransactionClient,
  { shared = true, ...input }: RenameInput,
): Promise<void> {
  if (input.names.size === 0) {
    return;
  }

  const normalized = { ...input, language: getBaseLanguage(input.language) };

  if (shared) {
    await renameSharedGraphs(tx, normalized);
    await renameWritingItems(tx, normalized);
  }

  await renamePlans(tx, normalized);
  await renameResults(tx, normalized);
}
