import { type AiGenerationContext } from "@zoonk/ai/provenance/ai-generation-event";
import { combineTaskProvenance } from "@zoonk/ai/provenance/combine-task-provenance";
import { type TaskProvenance } from "@zoonk/ai/provenance/task-provenance";
import { type CallWait, chooseServiceTier } from "@zoonk/ai/provider-options";
import { type ConfirmedDataTable } from "@zoonk/ai/tasks/data-tables/confirmed-data-table";
import { type DrawingRequest } from "@zoonk/ai/tasks/items/item-schemas";
import { type ItemSetDrawing, writeItemSet } from "@zoonk/ai/tasks/items/write-item-set";
import { pickMockSetTargets } from "@zoonk/core/exams/mocks/prepare-mock-questions";
import {
  type ItemSetToStore,
  type WrittenSetItem,
} from "@zoonk/core/library/items/create-item-set";
import { type ItemGuideline } from "@zoonk/core/library/items/item-guideline";
import { prepareWrittenItemSet } from "@zoonk/core/library/items/prepare-item-set";
import { type ItemSetTarget, pickItemSetTargets } from "@zoonk/core/lookahead/item-set-targets";
import { type ContentAnalytics, toContentAnalytics } from "../../_shared/content-analytics";
import { storeKeyCheckedItemSet } from "../../_shared/item-set-steps";
import { readItemGuideline } from "../read-item-guideline";
import { readItemSetData } from "../read-item-set-data";
import { screenMockSet } from "./mock-set-overlap";

/** Questions on one stimulus: enough to need reading it well, few enough for one sitting. */
const QUESTIONS_PER_SET = { multipleChoice: 3, trueFalse: 4 } as const;

type ItemSetWrite = { analytics?: ContentAnalytics; target: ItemSetTarget; workflowRunId: string };

export async function pickItemSetTargetsStep(goalId: string): Promise<ItemSetTarget[]> {
  "use step";

  return pickItemSetTargets({ goalId });
}

export async function pickMockSetTargetsStep(input: Parameters<typeof pickMockSetTargets>[0]) {
  "use step";
  return pickMockSetTargets(input);
}

type SetWrite = {
  analytics: AiGenerationContext;
  count: number;
  wait: CallWait;
  first: ItemSetTarget["skills"][number];
  goalId?: string;
  guideline: ItemGuideline | null;
  tables: ConfirmedDataTable[];
  target: ItemSetTarget;
};

/** A drawn set's second call, which keeps the cost of the first call that asked for it. */
type SetDrawing = ItemSetDrawing & { asked: TaskProvenance };

/**
 * A first call returns a text or case set, or the drawing it asked for; with `drawing`, the set
 * written around that drawing.
 */
async function writeItemSetStep({
  analytics,
  drawing,
  first,
  goalId,
  guideline,
  tables,
  target,
  count,
  wait,
}: SetWrite & { drawing?: SetDrawing }): Promise<{
  prepared: ItemSetToStore<WrittenSetItem> | null;
  provenance: TaskProvenance;
  request: DrawingRequest | null;
}> {
  "use step";

  const { format, skills, usedTitles } = target;

  const { data, provenance } = await writeItemSet({
    analytics,
    country: first.country,
    data: tables,
    drawing: drawing && { family: drawing.family, reading: drawing.reading },
    examFormat: first.exam,
    format,
    language: first.language,
    mockOnly: Boolean(goalId),
    practitioner: first.audience === "practitioner",
    questionCount: count,
    serviceTier: chooseServiceTier({ wait }),
    skills: skills.map((skill) => ({
      description: skill.description,
      level: skill.level ?? "intermediate",
      name: skill.name,
      usedSituations: skill.usedSituations,
    })),
    sources: guideline?.sources,
    targetLanguage: first.targetLanguage,
    usedTitles,
  });

  const written = data.set;
  // The set's run is the call that wrote it; the call that asked for its drawing adds its cost.
  const stored = drawing ? combineTaskProvenance([provenance, drawing.asked]) : provenance;

  const prepared =
    written &&
    prepareWrittenItemSet({
      examBlueprintId: first.exam?.blueprintId ?? null,
      format,
      language: first.language,
      optionCount: format === "multipleChoice" ? (first.exam?.optionCount ?? null) : null,
      optionLanguage: first.targetLanguage,
      provenance: stored,
      skillIds: skills.map((skill) => skill.id),
      tables,
      written,
      writtenFrom: guideline?.source,
    });

  return { prepared, provenance, request: data.request };
}

/** A set whose first call asked for a drawing is written again around it. */
async function writeSet(write: SetWrite): Promise<ItemSetToStore<WrittenSetItem> | null> {
  const asked = await writeItemSetStep(write);

  if (!asked.request) {
    return asked.prepared;
  }

  const { kind, reading } = asked.request;

  const drawn = await writeItemSetStep({
    ...write,
    drawing: { asked: asked.provenance, family: kind, reading },
  });

  return drawn.prepared;
}

/**
 * The stored set's id; null when none passed its checks. With `guideline`, the set is written from
 * what the caller read instead.
 */
export async function prepareItemSet({
  analytics,
  target,
  workflowRunId,
  goalId,
  guideline: read,
  wait = "later",
}: ItemSetWrite & { goalId?: string; guideline?: ItemGuideline | null; wait?: CallWait }): Promise<
  string | null
> {
  const [first] = target.skills;

  if (!first) {
    return null;
  }

  const context = toContentAnalytics({ analytics, scope: first, workflowRunId });
  const count = goalId ? target.skills.length : QUESTIONS_PER_SET[target.format];

  const [tables, guideline] = await Promise.all([
    readItemSetData({ analytics, target, wait, workflowRunId }),
    read === undefined
      ? readItemGuideline({ analytics, skills: target.skills, wait, workflowRunId })
      : read,
  ]);

  const written = await writeSet({
    analytics: context,
    count,
    first,
    goalId,
    guideline,
    tables,
    target,
    wait,
  });

  const set =
    goalId && written
      ? await screenMockSet({ goalId, set: written, wait, workflowRunId })
      : written;

  return storeKeyCheckedItemSet({ analytics: context, set, wait });
}
