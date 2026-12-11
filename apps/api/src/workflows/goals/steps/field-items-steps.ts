import { type ItemDrawing, generateItems } from "@zoonk/ai/tasks/items/generate-items";
import { type DrawingRequest, type GeneratedItem } from "@zoonk/ai/tasks/items/item-schemas";
import { loadSkillDataTables } from "@zoonk/core/library/data-tables/load-data-tables";
import { type KeyCheckedItem } from "@zoonk/core/library/items/check-item-keys";
import { createItems } from "@zoonk/core/library/items/create-items";
import {
  FIELD_ITEMS_PER_SKILL,
  type FieldItemTarget,
  listGoalFieldItemTargets,
  listLessonFieldItemTargets,
} from "@zoonk/core/library/items/field-items";
import { resolveGoalField } from "@zoonk/core/library/items/goal-field";
import { type ItemGuideline } from "@zoonk/core/library/items/item-guideline";
import { drawGeneratedItems } from "@zoonk/core/library/items/item-visuals";
import { type ContentAnalytics, toContentAnalytics } from "../../_shared/content-analytics";
import { startPictureChecks } from "../../images/start-picture-checks";
import { writeItemsWithDrawings } from "../item-drawings";
import { readItemGuideline } from "../read-item-guideline";
import { checkItemKeysStep } from "./item-keys-step";

type FieldItemsWrite = {
  analytics?: ContentAnalytics;
  target: FieldItemTarget;
  workflowRunId: string;
};

type WrittenItems = Awaited<ReturnType<typeof generateItems>>;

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

/** A first call, or with `drawing` the questions it asked to show with a drawing of one family. */
async function writeFieldItemsStep({
  analytics,
  drawing,
  guideline,
  target,
  workflowRunId,
}: FieldItemsWrite & { drawing?: ItemDrawing; guideline: ItemGuideline | null }): Promise<{
  items: GeneratedItem[];
  provenance: WrittenItems["provenance"];
  requests: DrawingRequest[];
}> {
  "use step";

  const { field, skill, usedSituations } = target;
  const tables = await loadSkillDataTables([skill.id]);

  const { data, provenance } = await generateItems({
    analytics: toContentAnalytics({ analytics, scope: skill, workflowRunId }),
    count: FIELD_ITEMS_PER_SKILL,
    country: skill.country,
    data: tables,
    drawing,
    field,
    format: "multipleChoice",
    language: skill.language,
    level: skill.level ?? "beginner",
    practitioner: skill.audience === "practitioner",
    skill: { description: skill.description, example: skill.example, name: skill.name },
    sources: guideline?.sources,
    usedSituations,
  });

  return {
    items: drawGeneratedItems({ items: data.items, tables }),
    provenance,
    requests: data.requests,
  };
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
