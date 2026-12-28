import { type ConfirmedDataTable } from "@zoonk/ai/tasks/data-tables/confirmed-data-table";
import { type GeneratedItem } from "@zoonk/ai/tasks/items/item-schemas";
import { type PlacementQuickFormat } from "@zoonk/core/learner/placement/placement-quick-format";
import { toContentAnalytics } from "@zoonk/core/library/generation/content-analytics";
import { type KeyCheckedItem } from "@zoonk/core/library/items/check-item-keys";
import { type ItemGuideline } from "@zoonk/core/library/items/item-guideline";
import { withPastQuestions } from "@zoonk/core/library/items/past-question-examples";
import { toPlacementItemBatches } from "@zoonk/core/library/items/placement-item-batches";
import {
  type PlacementProvenance,
  type PlacementSkillBatch,
  type WriteContext,
  writePlacementBatch,
  writePlacementDrawing,
} from "@zoonk/core/library/items/write-skill-items";
import { isGoalFocusTestAsking } from "@zoonk/core/lookahead/focus-test-asking";
import { type PlacementChoice } from "@zoonk/core/lookahead/item-exam";
import {
  type PlacementItemFormat,
  type PlacementItemPick,
  pickPlacementItemSkills,
} from "@zoonk/core/lookahead/placement-item-skills";
import { settle } from "../../_shared/workflow-report";
import { startPictureChecks } from "../../images/start-picture-checks";
import { loadSkillDataTablesStep, saveItems } from "./store-items";

const DEFAULT_QUICK_COUNT = 1;

type PlacementAnalytics = ReturnType<typeof toContentAnalytics>;

type SourceVersion = ItemGuideline["source"];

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

  const { count, unchecked } = await saveItems({
    ...written,
    analytics,
    contentOwner: skill.contentOwner,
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

  return count;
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
  /** For a Review or a fight, which ask an exam's kind of question in about a minute. */
  review?: boolean;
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
  review = false,
  skillIds,
}: PlacementItemsRequest): Promise<{
  batches: PlacementSkillBatch[];
  prioritySkillIds: string[];
  quickFormat: PlacementQuickFormat;
}> {
  "use step";

  const { prioritySkillIds, quickFormat, skills } = await pickPlacementItemSkills({
    choice,
    exceptAnswered,
    forPlacement,
    formats,
    goalId,
    quickNeeded,
    skillIds,
  });

  const batches = toPlacementItemBatches({
    quickCount,
    skills: review ? await Promise.all(skills.map((skill) => withPastQuestions(skill))) : skills,
  });

  return { batches, prioritySkillIds, quickFormat };
}

export async function writePlacementBatchStep(input: Parameters<typeof writePlacementBatch>[0]) {
  "use step";
  return writePlacementBatch(input);
}

export async function writePlacementDrawingStep(
  input: Parameters<typeof writePlacementDrawing>[0],
) {
  "use step";
  return writePlacementDrawing(input);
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
  const tables = await loadSkillDataTablesStep(skills.map((skill) => skill.id));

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
