import { type CallWait, chooseServiceTier } from "@zoonk/ai/provider-options";
import { type ConfirmedDataTable } from "@zoonk/ai/tasks/data-tables/confirmed-data-table";
import { type ItemDrawing, generateItems } from "@zoonk/ai/tasks/items/generate-items";
import { type GeneratedItem } from "@zoonk/ai/tasks/items/item-schemas";
import {
  type PlacementSkillItems,
  generatePlacementItems,
} from "@zoonk/ai/tasks/items/placement-items";
import { loadSkillDataTables } from "@zoonk/core/library/data-tables/load-data-tables";
import { type KeyCheckedItem } from "@zoonk/core/library/items/check-item-keys";
import { createItems } from "@zoonk/core/library/items/create-items";
import { type ItemGuideline } from "@zoonk/core/library/items/item-guideline";
import { drawGeneratedItems } from "@zoonk/core/library/items/item-visuals";
import { isGoalFocusTestAsking } from "@zoonk/core/lookahead/focus-test-asking";
import { type PlacementChoice } from "@zoonk/core/lookahead/item-exam";
import {
  type PlacementItemFormat,
  type PlacementItemPick,
  type PlacementItemPicks,
  isTapWorthStoring,
  pickPlacementItemSkills,
} from "@zoonk/core/lookahead/placement-item-skills";
import { type ContentAnalytics, toContentAnalytics } from "../../_shared/content-analytics";
import { settle } from "../../_shared/workflow-report";
import { startPictureChecks } from "../../images/start-picture-checks";
import { type PlacementSkillWrite, toPlacementItemBatches } from "../placement-item-batches";

const DEFAULT_QUICK_COUNT = 1;

/** A placement question decides whether a learner skips lessons, so it's written at high reasoning. */
const PLACEMENT_REASONING = "high";

type WriteContext = { analytics?: ContentAnalytics; workflowRunId: string };

type PlacementQuickFormat = PlacementItemPicks["quickFormat"];

type PlacementProvenance = Awaited<ReturnType<typeof generatePlacementItems>>["provenance"];

type PlacementAnalytics = ReturnType<typeof toContentAnalytics>;

type SourceVersion = ItemGuideline["source"];

export type PlacementSkillBatch = PlacementSkillWrite<PlacementItemPick>[];

/** A multiple-choice tap question is "select all that apply", whose key a blind solve checks. */
export type CheckedSkillItems = {
  quick: KeyCheckedItem[];
  selectAll: KeyCheckedItem[];
  taps: GeneratedItem[];
};

type SkillItems =
  | { format: PlacementQuickFormat; items: KeyCheckedItem[]; select?: "all" }
  | { format: "matchPairs" | "order"; items: GeneratedItem[] };

export function getQuickOptionCount({
  quickFormat,
  skill,
}: {
  quickFormat: PlacementQuickFormat;
  skill: Pick<PlacementItemPick, "exam">;
}): number | null {
  return quickFormat === "multipleChoice" ? (skill.exam?.optionCount ?? null) : null;
}

async function storeSkillItems({
  analytics,
  optionCount,
  provenance,
  skill,
  source,
  tables,
  ...written
}: SkillItems & {
  analytics: PlacementAnalytics;
  optionCount: number | null;
  provenance: PlacementProvenance;
  skill: PlacementItemPick;
  source: SourceVersion | null;
  tables: ConfirmedDataTable[];
}): Promise<number> {
  if (written.items.length === 0) {
    return 0;
  }

  const { created, unchecked } = await createItems({
    ...written,
    analytics,
    examBlueprintId: skill.exam?.blueprintId ?? null,
    language: skill.language,
    optionCount,
    optionLanguage: skill.targetLanguage,
    provenance,
    skillId: skill.id,
    source,
    tables,
  });

  await startPictureChecks({ analytics, assetIds: unchecked });

  return created.length;
}

async function storePlacementItems({
  analytics,
  items,
  provenance,
  quickFormat,
  skill,
  source,
  tables,
}: {
  analytics: PlacementAnalytics;
  items: CheckedSkillItems;
  provenance: PlacementProvenance;
  quickFormat: PlacementQuickFormat;
  skill: PlacementItemPick;
  source: SourceVersion | null;
  tables: ConfirmedDataTable[];
}): Promise<boolean> {
  const shared = { analytics, provenance, skill, source, tables };

  const tapsOf = (format: "matchPairs" | "order") =>
    items.taps.filter((item) => item.format === format);

  const stored = await Promise.all([
    storeSkillItems({
      ...shared,
      format: quickFormat,
      items: items.quick,
      optionCount: getQuickOptionCount({ quickFormat, skill }),
    }),
    storeSkillItems({
      ...shared,
      format: "multipleChoice",
      items: items.selectAll,
      optionCount: null,
      select: "all",
    }),
    storeSkillItems({
      ...shared,
      format: "matchPairs",
      items: tapsOf("matchPairs"),
      optionCount: null,
    }),
    storeSkillItems({ ...shared, format: "order", items: tapsOf("order"), optionCount: null }),
  ]);

  return stored.some((count) => count > 0);
}

export type PlacementItemsRequest = WriteContext & {
  choice?: PlacementChoice;
  exceptAnswered?: boolean;
  forPlacement?: boolean;
  formats?: readonly PlacementItemFormat[];
  goalId: string;
  later?: boolean;
  quickCount?: number;
  quickNeeded?: number;
  skillIds?: string[];
};

export async function pickPlacementBatchesStep({
  choice,
  exceptAnswered,
  forPlacement,
  formats,
  goalId,
  quickCount = DEFAULT_QUICK_COUNT,
  quickNeeded,
  skillIds,
}: PlacementItemsRequest): Promise<{
  batches: PlacementSkillBatch[];
  prioritySkillIds: string[];
  quickFormat: PlacementQuickFormat;
}> {
  "use step";

  const { confirmingCount, prioritySkillIds, quickFormat, skills } = await pickPlacementItemSkills({
    choice,
    exceptAnswered,
    forPlacement,
    formats,
    goalId,
    quickNeeded,
    skillIds,
  });

  return {
    batches: toPlacementItemBatches({ quickCount: quickCount + confirmingCount, skills }),
    prioritySkillIds,
    quickFormat,
  };
}

export type PlacementBatch = WriteContext & {
  quickFormat: PlacementQuickFormat;
  skills: PlacementSkillBatch;
  wait?: CallWait;
};

/** Passages of the guideline edition the batch's skills rest on (`readItemGuideline`). */
type BatchSources = { sources?: string | null };

/** Null for a batch without skills; otherwise each skill's questions in the batch's order. */
export async function writePlacementBatchStep({
  analytics,
  quickFormat,
  skills,
  sources,
  wait = "soon",
  workflowRunId,
}: PlacementBatch & BatchSources): Promise<{
  items: PlacementSkillItems[];
  provenance: PlacementProvenance;
} | null> {
  "use step";

  const [first] = skills;

  if (!first) {
    return null;
  }

  const tables = await loadSkillDataTables(skills.map((skill) => skill.id));

  const { data, provenance } = await generatePlacementItems({
    analytics: toContentAnalytics({ analytics, scope: first, workflowRunId }),
    country: first.country,
    data: tables,
    examFormat: first.exam,
    language: first.language,
    practitioner: first.audience === "practitioner",
    quickFormat,
    serviceTier: chooseServiceTier({ wait }),
    skills: skills.map((skill) => ({
      description: skill.description,
      level: skill.level ?? "beginner",
      name: skill.name,
      quickCount: skill.quickCount,
      tapCount: skill.tapCount,
      usedSituations: skill.usedSituations,
    })),
    sources,
    targetLanguage: first.targetLanguage,
  });

  const items = data.skills.map(({ quick, requests, taps }) => ({
    quick: drawGeneratedItems({ items: quick, tables }),
    requests,
    taps: drawGeneratedItems({ items: taps, tables }).filter((item) => isTapWorthStoring(item)),
  }));

  return { items, provenance };
}

/**
 * The quick questions a batch asked to show with a drawing, for one skill and family. It reads the
 * batch's tables, which the batch's storage checks its drawings against.
 */
export async function writePlacementDrawingStep({
  analytics,
  batchSkillIds,
  drawing,
  quickFormat,
  skill,
  sources,
  wait = "soon",
  workflowRunId,
}: WriteContext &
  BatchSources & {
    batchSkillIds: string[];
    drawing: ItemDrawing;
    quickFormat: PlacementQuickFormat;
    skill: PlacementSkillBatch[number];
    wait?: CallWait;
  }): Promise<{ items: GeneratedItem[]; provenance: PlacementProvenance }> {
  "use step";

  const tables = await loadSkillDataTables(batchSkillIds);

  const { data, provenance } = await generateItems({
    analytics: toContentAnalytics({ analytics, scope: skill, workflowRunId }),
    country: skill.country,
    data: tables,
    drawing,
    examFormat: skill.exam,
    format: quickFormat,
    language: skill.language,
    level: skill.level ?? "beginner",
    practitioner: skill.audience === "practitioner",
    reasoning: PLACEMENT_REASONING,
    serviceTier: chooseServiceTier({ wait }),
    skill: { description: skill.description, name: skill.name },
    sources,
    targetLanguage: skill.targetLanguage,
    typical: skill.quickCount === 1,
    usedSituations: skill.usedSituations,
  });

  return { items: drawGeneratedItems({ items: data.items, tables }), provenance };
}

/** The ids of the skills that got any question stored. */
export async function storePlacementBatchStep({
  analytics,
  items,
  provenance,
  quickFormat,
  skills,
  source = null,
  workflowRunId,
}: WriteContext & {
  items: CheckedSkillItems[];
  provenance: PlacementProvenance;
  quickFormat: PlacementQuickFormat;
  skills: PlacementSkillBatch;
  /** The guideline edition the batch was written from, so a newer one flags its questions. */
  source?: SourceVersion | null;
}): Promise<string[]> {
  "use step";

  const tables = await loadSkillDataTables(skills.map((skill) => skill.id));

  const stored = await settle(
    "placementItemStores",
    skills.map((skill, index) =>
      storePlacementItems({
        analytics: toContentAnalytics({ analytics, scope: skill, workflowRunId }),
        items: items[index] ?? { quick: [], selectAll: [], taps: [] },
        provenance,
        quickFormat,
        skill,
        source,
        tables,
      }),
    ),
  );

  return skills.flatMap((skill, index) => {
    const result = stored[index];
    return result?.status === "fulfilled" && result.value ? [skill.id] : [];
  });
}

export async function isGoalFocusTestAskingStep(goalId: string): Promise<boolean> {
  "use step";

  return isGoalFocusTestAsking(goalId);
}
