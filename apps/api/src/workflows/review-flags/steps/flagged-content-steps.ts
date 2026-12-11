import {
  STATUTE_DRILL_OPTION_COUNT,
  type StatuteDrill,
  generateStatuteDrills,
} from "@zoonk/ai/tasks/items/statute-drills";
import { checkStatuteDrillKeys } from "@zoonk/core/exams/statutes/statute-drill-targets";
import { type KeyCheckedItem } from "@zoonk/core/library/items/check-item-keys";
import { type ItemGuideline } from "@zoonk/core/library/items/item-guideline";
import {
  type FlaggedContent,
  type FlaggedDrillGroup,
  prepareFlaggedContent,
  recordFailedDrillRewrites,
} from "@zoonk/core/library/review-flags/flagged-content";
import {
  type FlaggedItemRewrite,
  retireRewrittenItems,
} from "@zoonk/core/library/review-flags/flagged-items";
import { replaceFlaggedDrills } from "@zoonk/core/library/review-flags/rewrite-flagged-drills";
import { readItemGuideline } from "../../goals/read-item-guideline";
import { prepareSkillFieldItems } from "../../goals/steps/field-items-steps";
import { prepareItemSet } from "../../goals/steps/item-set-step";

export async function prepareFlaggedContentStep(input: {
  flagIds?: string[];
}): Promise<FlaggedContent> {
  "use step";

  return prepareFlaggedContent(input);
}

type FlaggedDrillsRewrite = { group: FlaggedDrillGroup; workflowRunId: string };

type WrittenDrills = Awaited<ReturnType<typeof generateStatuteDrills>>;

function toDrillAnalytics(workflowRunId: string) {
  return { contentScope: "shared", traceId: workflowRunId } as const;
}

async function writeFlaggedDrillsStep({
  group,
  workflowRunId,
}: FlaggedDrillsRewrite): Promise<{
  drills: StatuteDrill[];
  provenance: WrittenDrills["provenance"];
}> {
  "use step";

  const { data, provenance } = await generateStatuteDrills({
    analytics: toDrillAnalytics(workflowRunId),
    articles: [group.article],
    count: group.itemIds.length,
    fillInTheBlank: group.format === "typed",
    language: group.language,
    law: group.law,
    practitioner: group.practitioner,
    style: group.style,
  });

  return { drills: data.drills, provenance };
}

async function checkFlaggedDrillsStep({
  drills,
  group,
  workflowRunId,
}: FlaggedDrillsRewrite & { drills: StatuteDrill[] }): Promise<KeyCheckedItem<StatuteDrill>[]> {
  "use step";

  return checkStatuteDrillKeys({
    analytics: toDrillAnalytics(workflowRunId),
    articles: [group.article],
    drills,
    language: group.language,
    law: group.law,
    optionCount: STATUTE_DRILL_OPTION_COUNT,
  });
}

async function replaceFlaggedDrillsStep({
  drills,
  group,
  provenance,
}: FlaggedDrillsRewrite & {
  drills: KeyCheckedItem<StatuteDrill>[];
  provenance: WrittenDrills["provenance"];
}): Promise<number> {
  "use step";

  return replaceFlaggedDrills({
    drills,
    group,
    optionCount: STATUTE_DRILL_OPTION_COUNT,
    provenance,
  });
}

export async function rewriteFlaggedDrills(input: FlaggedDrillsRewrite): Promise<number> {
  const { drills, provenance } = await writeFlaggedDrillsStep(input);
  const kept = await checkFlaggedDrillsStep({ ...input, drills });

  return replaceFlaggedDrillsStep({ ...input, drills: kept, provenance });
}

export async function recordFailedDrillRewriteStep(group: FlaggedDrillGroup): Promise<void> {
  "use step";
  await recordFailedDrillRewrites({ itemIds: group.itemIds, preparedAt: group.preparedAt });
}

export async function recordFailedItemRewriteStep(rewrite: FlaggedItemRewrite): Promise<void> {
  "use step";
  await recordFailedDrillRewrites({ itemIds: rewrite.itemIds, preparedAt: rewrite.preparedAt });
}

async function retireRewrittenItemsStep(rewrite: FlaggedItemRewrite): Promise<void> {
  "use step";
  await retireRewrittenItems({ itemIds: rewrite.itemIds, preparedAt: rewrite.preparedAt });
}

type WrittenRewrite = Exclude<FlaggedItemRewrite, { kind: "retire" }>;

/**
 * The edition the flags' notice is about, read without naming the guideline again; undefined for a
 * notice on another kind of source, whose writer reads as it always does. Throws when the edition
 * can't be read, so the flags stay open instead of closing on questions written without it.
 */
async function readRewriteGuideline({
  rewrite,
  workflowRunId,
}: {
  rewrite: WrittenRewrite;
  workflowRunId: string;
}): Promise<ItemGuideline | undefined> {
  if (!rewrite.sourceId) {
    return undefined;
  }

  const guideline = await readItemGuideline({
    skills: rewrite.kind === "set" ? rewrite.target.skills : [rewrite.target.skill],
    sourceId: rewrite.sourceId,
    wait: "later",
    workflowRunId,
  });

  if (!guideline) {
    throw new Error("The guideline edition the flagged questions are about has no readable text.");
  }

  return guideline;
}

/** Whether the ordinary writer stored new questions in place of the flagged ones. */
async function writeReplacement({
  rewrite,
  workflowRunId,
}: {
  rewrite: FlaggedItemRewrite;
  workflowRunId: string;
}): Promise<boolean> {
  if (rewrite.kind === "retire") {
    return true;
  }

  const guideline = await readRewriteGuideline({ rewrite, workflowRunId });

  if (rewrite.kind === "set") {
    return (await prepareItemSet({ guideline, target: rewrite.target, workflowRunId })) !== null;
  }

  return (await prepareSkillFieldItems({ guideline, target: rewrite.target, workflowRunId })) > 0;
}

/**
 * Writes flagged practice questions again through the writer that wrote them, from the guideline
 * edition their notice is about, then retires the flagged ones. Throws when nothing was written, so
 * the sweep records the failure and doesn't pay for it again.
 */
export async function rewriteFlaggedItems({
  rewrite,
  workflowRunId,
}: {
  rewrite: FlaggedItemRewrite;
  workflowRunId: string;
}): Promise<number> {
  if (!(await writeReplacement({ rewrite, workflowRunId }))) {
    throw new Error("No question passed its checks for the flagged practice questions.");
  }

  await retireRewrittenItemsStep(rewrite);
  return rewrite.itemIds.length;
}
