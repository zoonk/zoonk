import {
  type ContentAnalytics,
  toContentAnalytics,
} from "@zoonk/core/library/generation/content-analytics";
import { type KeyCheckedItem } from "@zoonk/core/library/items/check-item-keys";
import {
  type FieldItemTarget,
  listGoalFieldItemTargets,
  listLessonFieldItemTargets,
} from "@zoonk/core/library/items/field-items";
import { resolveGoalField } from "@zoonk/core/library/items/goal-field";
import { type ItemSources } from "@zoonk/core/library/items/item-sources";
import {
  type FieldItemsWrite,
  type WrittenItems,
  writeFieldItems,
} from "@zoonk/core/library/items/write-skill-items";
import { startPictureChecks } from "../../images/start-picture-checks";
import { writeItemsWithDrawings } from "../item-drawings";
import { readItemSources } from "../read-item-sources";
import { checkItemKeysStep } from "./item-keys-step";
import { loadSkillDataTablesStep, saveItems } from "./store-items";

async function resolveGoalFieldStep({
  analytics,
  goalId,
  workflowRunId,
}: {
  analytics?: ContentAnalytics;
  goalId: string;
  workflowRunId: string;
}): Promise<string | null> {
  "use step";

  return resolveGoalField({ analytics: { ...analytics, traceId: workflowRunId }, goalId });
}

/** Null when sorting failed: field practice is extra, and the next preparation tries again. */
export async function readGoalField(input: {
  analytics?: ContentAnalytics;
  goalId: string;
  workflowRunId: string;
}): Promise<string | null> {
  // oxlint-disable-next-line zoonk/no-silent-catch -- Field practice is extra, and the next preparation sorts the field again.
  const [resolved] = await Promise.allSettled([resolveGoalFieldStep(input)]);
  return resolved.status === "fulfilled" ? resolved.value : null;
}

export async function listGoalFieldItemTargetsStep(input: {
  field: string;
  goalId: string;
}): Promise<FieldItemTarget[]> {
  "use step";

  return listGoalFieldItemTargets(input);
}

export async function listLessonFieldItemTargetsStep(input: {
  field: string;
  goalId: string;
  lessonIds: string[];
}): Promise<FieldItemTarget[]> {
  "use step";

  return listLessonFieldItemTargets(input);
}

async function writeFieldItemsStep(input: Parameters<typeof writeFieldItems>[0]) {
  "use step";
  return writeFieldItems(input);
}

async function storeFieldItemsStep({
  analytics,
  items,
  provenance,
  sources,
  target,
  workflowRunId,
}: FieldItemsWrite & {
  items: KeyCheckedItem[];
  provenance: WrittenItems["provenance"];
  sources: ItemSources;
}): Promise<number> {
  const { contentOwner, field, skill } = target;
  const context = toContentAnalytics({ analytics, scope: skill, workflowRunId });

  const { count, unchecked } = await saveItems({
    analytics: context,
    contentOwner,
    field,
    format: "multipleChoice",
    items,
    language: skill.language,
    provenance,
    skillId: skill.id,
    source: sources.source,
    tables: await loadSkillDataTablesStep([skill.id]),
  });

  await startPictureChecks({ analytics: context, assetIds: unchecked });

  return count;
}

/** With `sources`, the questions are written from what the caller read instead. */
export async function prepareSkillFieldItems(
  input: FieldItemsWrite & { sources?: ItemSources },
): Promise<number> {
  const { analytics, target, workflowRunId } = input;

  const sources =
    input.sources ??
    (await readItemSources({ analytics, skills: [target.skill], wait: "soon", workflowRunId }));

  const first = await writeFieldItemsStep({ ...input, sources });

  const written = await writeItemsWithDrawings({
    first,
    writeDrawing: (drawing) => writeFieldItemsStep({ ...input, drawing, sources }),
  });

  const { kept } = await checkItemKeysStep({
    analytics: toContentAnalytics({ analytics, scope: target.skill, workflowRunId }),
    items: written.items,
    language: target.skill.language,
    sources,
    wait: "soon",
  });

  return storeFieldItemsStep({
    ...input,
    items: kept.map(({ item }) => item),
    provenance: written.provenance,
    sources,
  });
}
