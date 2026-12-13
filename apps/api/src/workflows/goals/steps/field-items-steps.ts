import { loadSkillDataTables } from "@zoonk/core/library/data-tables/load-data-tables";
import {
  type ContentAnalytics,
  toContentAnalytics,
} from "@zoonk/core/library/generation/content-analytics";
import { type KeyCheckedItem } from "@zoonk/core/library/items/check-item-keys";
import { createItems } from "@zoonk/core/library/items/create-items";
import {
  type FieldItemTarget,
  listGoalFieldItemTargets,
  listLessonFieldItemTargets,
} from "@zoonk/core/library/items/field-items";
import { resolveGoalField } from "@zoonk/core/library/items/goal-field";
import { type ItemGuideline } from "@zoonk/core/library/items/item-guideline";
import {
  type FieldItemsWrite,
  type WrittenItems,
  writeFieldItems,
} from "@zoonk/core/library/items/write-skill-items";
import { startPictureChecks } from "../../images/start-picture-checks";
import { writeItemsWithDrawings } from "../item-drawings";
import { readItemGuideline } from "../read-item-guideline";
import { checkItemKeysStep } from "./item-keys-step";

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
  guideline,
  items,
  provenance,
  target,
  workflowRunId,
}: FieldItemsWrite & {
  guideline: ItemGuideline | null;
  items: KeyCheckedItem[];
  provenance: WrittenItems["provenance"];
}): Promise<number> {
  "use step";

  const { field, skill } = target;
  const context = toContentAnalytics({ analytics, scope: skill, workflowRunId });

  const { created, unchecked } = await createItems({
    analytics: context,
    field,
    format: "multipleChoice",
    items,
    language: skill.language,
    provenance,
    skillId: skill.id,
    source: guideline?.source,
    tables: await loadSkillDataTables([skill.id]),
  });

  await startPictureChecks({ analytics: context, assetIds: unchecked });

  return created.length;
}

/** With `guideline`, the questions are written from what the caller read instead. */
export async function prepareSkillFieldItems(
  input: FieldItemsWrite & { guideline?: ItemGuideline | null },
): Promise<number> {
  const { analytics, target, workflowRunId } = input;

  const guideline =
    input.guideline === undefined
      ? await readItemGuideline({ analytics, skills: [target.skill], wait: "soon", workflowRunId })
      : input.guideline;

  const first = await writeFieldItemsStep({ ...input, guideline });

  const written = await writeItemsWithDrawings({
    first,
    writeDrawing: (drawing) => writeFieldItemsStep({ ...input, drawing, guideline }),
  });

  const { kept } = await checkItemKeysStep({
    analytics: toContentAnalytics({ analytics, scope: target.skill, workflowRunId }),
    items: written.items,
    language: target.skill.language,
    wait: "soon",
  });

  return storeFieldItemsStep({
    ...input,
    guideline,
    items: kept.map(({ item }) => item),
    provenance: written.provenance,
  });
}
