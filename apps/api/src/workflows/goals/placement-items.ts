import { combineTaskProvenance } from "@zoonk/ai/provenance/combine-task-provenance";
import { type CallWait } from "@zoonk/ai/provider-options";
import { type GeneratedItem } from "@zoonk/ai/tasks/items/item-schemas";
import { type PlacementSkillItems } from "@zoonk/ai/tasks/items/placement-items";
import { type ContentAnalytics, toContentAnalytics } from "../_shared/content-analytics";
import { settle } from "../_shared/workflow-report";
import { ensureGoalExamWordsStep } from "../research/steps/exam-words-steps";
import { writeRequestedDrawings } from "./item-drawings";
import { readItemGuideline } from "./read-item-guideline";
import { checkItemKeysStep } from "./steps/item-keys-step";
import {
  type CheckedSkillItems,
  type PlacementBatch,
  type PlacementItemsRequest,
  getQuickOptionCount,
  isGoalFocusTestAskingStep,
  pickPlacementBatchesStep,
  storePlacementBatchStep,
  writePlacementBatchStep,
  writePlacementDrawingStep,
} from "./steps/placement-items-steps";

export type PlacementItemsWritten = { failed: number; written: number };

/** The first pick's tap questions come right after its quick one, so both are a learner's wait. */
function getBatchWait({
  batch,
  priority,
  later,
}: {
  batch: PlacementBatch["skills"];
  priority: ReadonlySet<string>;
  later: boolean;
}): CallWait {
  if (later) {
    return "later";
  }

  return batch.some((skill) => priority.has(skill.id)) ? "learner" : "soon";
}

/** A skill counts once, though the first pick's quick and tap questions are written apart. */
function countWritten({
  batches,
  results,
}: {
  batches: readonly PlacementBatch["skills"][];
  results: readonly PromiseSettledResult<string[]>[];
}): PlacementItemsWritten {
  const picked = new Set(batches.flat().map((skill) => skill.id));

  const stored = new Set(
    results.flatMap((result) => (result.status === "fulfilled" ? result.value : [])),
  );

  return { failed: picked.size - stored.size, written: stored.size };
}

type SkillItem = { item: GeneratedItem; skill: number };

type WrittenBatch = NonNullable<Awaited<ReturnType<typeof writePlacementBatchStep>>>;

/**
 * Writes the quick questions each skill asked to show with a drawing and adds them to that skill's
 * quick questions, under the batch's provenance joined with theirs.
 */
async function addRequestedDrawings({
  batch,
  sources,
  written,
}: {
  batch: PlacementBatch & { wait: CallWait };
  sources: string | null;
  written: WrittenBatch;
}): Promise<WrittenBatch> {
  const { quickFormat, skills, ...context } = batch;
  const batchSkillIds = skills.map((skill) => skill.id);

  const drawn = await Promise.all(
    written.items.map(async ({ requests }, index) => {
      const skill = skills[index];

      return skill
        ? writeRequestedDrawings({
            requests,
            writeDrawing: (drawing) =>
              writePlacementDrawingStep({
                ...context,
                batchSkillIds,
                drawing,
                quickFormat,
                skill,
                sources,
              }),
          })
        : [];
    }),
  );

  const items: PlacementSkillItems[] = written.items.map((skillItems, index) => ({
    ...skillItems,
    quick: [...skillItems.quick, ...(drawn[index] ?? []).flatMap((write) => write.items)],
  }));

  const provenance = combineTaskProvenance([
    written.provenance,
    ...drawn.flat().map((write) => write.provenance),
  ]);

  return { items, provenance };
}

/**
 * The batch's key checks run at the batch's own wait, so the first question stays a learner's call.
 * Its questions are written from the guideline edition the skills rest on, as practice is.
 */
async function preparePlacementBatch(
  batch: PlacementBatch & { wait: CallWait },
): Promise<string[]> {
  const { analytics, quickFormat, skills, wait, workflowRunId } = batch;
  const [first] = skills;
  const guideline = await readItemGuideline({ analytics, skills, wait, workflowRunId });
  const sources = guideline?.sources ?? null;
  const batchWritten = await writePlacementBatchStep({ ...batch, sources });

  if (!first || !batchWritten) {
    return [];
  }

  const written = await addRequestedDrawings({ batch, sources, written: batchWritten });

  const quick: SkillItem[] = written.items.flatMap((items, skill) =>
    items.quick.map((item) => ({ item, skill })),
  );

  const taps: SkillItem[] = written.items.flatMap((items, skill) =>
    items.taps.map((item) => ({ item, skill })),
  );

  const selectAll = taps.filter(({ item }) => item.format === "multipleChoice");

  const check = { language: first.language, optionLanguage: first.targetLanguage, wait };
  const checkAnalytics = toContentAnalytics({ analytics, scope: first, workflowRunId });

  const checkKeys = (
    entries: SkillItem[],
    answer: { optionCount?: number | null; select?: "all" },
  ) =>
    entries.length === 0
      ? { kept: [] }
      : checkItemKeysStep({
          ...check,
          ...answer,
          analytics: checkAnalytics,
          items: entries.map(({ item }) => item),
        });

  const [quickKept, selectAllKept] = await Promise.all([
    checkKeys(quick, { optionCount: getQuickOptionCount({ quickFormat, skill: first }) }),
    checkKeys(selectAll, { select: "all" }),
  ]);

  const ofSkill = (kept: (typeof quickKept)["kept"], entries: SkillItem[], skill: number) =>
    kept.filter(({ index }) => entries[index]?.skill === skill).map(({ item }) => item);

  const items: CheckedSkillItems[] = written.items.map((_, skill) => ({
    quick: ofSkill(quickKept.kept, quick, skill),
    selectAll: ofSkill(selectAllKept.kept, selectAll, skill),
    taps: taps
      .filter((tap) => tap.skill === skill && tap.item.format !== "multipleChoice")
      .map(({ item }) => item),
  }));

  return storePlacementBatchStep({
    analytics,
    items,
    provenance: written.provenance,
    quickFormat,
    skills,
    source: guideline?.source,
    workflowRunId,
  });
}

export async function preparePlacementItems(
  request: PlacementItemsRequest,
): Promise<PlacementItemsWritten> {
  const { analytics, later = false, workflowRunId } = request;
  await ensureGoalExamWordsStep(request.goalId);
  const { batches, prioritySkillIds, quickFormat } = await pickPlacementBatchesStep(request);

  const first = batches[0]?.[0]?.id;
  const priority = new Set(prioritySkillIds);

  if (first) {
    priority.add(first);
  }

  const results = await settle(
    "placementBatches",
    batches.map((skills) =>
      preparePlacementBatch({
        analytics,
        quickFormat,
        skills,
        wait: getBatchWait({ batch: skills, later, priority }),
        workflowRunId,
      }),
    ),
  );

  return countWritten({ batches, results });
}

/** A started Focus test's next questions, written ahead while it has something to ask. */
export async function prepareFocusTestItems({
  analytics,
  goalId,
  workflowRunId,
}: {
  analytics?: ContentAnalytics;
  goalId: string;
  workflowRunId: string;
}): Promise<PlacementItemsWritten> {
  if (!(await isGoalFocusTestAskingStep(goalId))) {
    return { failed: 0, written: 0 };
  }

  return preparePlacementItems({
    analytics,
    forPlacement: true,
    goalId,
    later: true,
    workflowRunId,
  });
}
