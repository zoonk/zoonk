import { type AiGenerationContext } from "@zoonk/ai/provenance/ai-generation-event";
import { type CallWait, chooseServiceTier } from "@zoonk/ai/provider-options";
import { type ConfirmedDataTable } from "@zoonk/ai/tasks/data-tables/confirmed-data-table";
import { writeItemSet } from "@zoonk/ai/tasks/items/write-item-set";
import { pickMockSetTargets } from "@zoonk/core/exams/mocks/prepare-mock-questions";
import {
  type ItemSetToStore,
  type WrittenSetItem,
} from "@zoonk/core/library/items/create-item-set";
import { prepareWrittenItemSet } from "@zoonk/core/library/items/prepare-item-set";
import { type ItemSetTarget, pickItemSetTargets } from "@zoonk/core/lookahead/item-set-targets";
import { type ContentAnalytics, toContentAnalytics } from "../../_shared/content-analytics";
import { storeKeyCheckedItemSet } from "../../_shared/item-set-steps";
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

async function writeItemSetStep({
  analytics,
  first,
  goalId,
  tables,
  target,
  count,
  wait,
}: {
  analytics: AiGenerationContext;
  count: number;
  wait: CallWait;
  first: ItemSetTarget["skills"][number];
  goalId?: string;
  tables: ConfirmedDataTable[];
  target: ItemSetTarget;
}): Promise<ItemSetToStore<WrittenSetItem> | null> {
  "use step";

  const { format, skills, usedTitles } = target;

  const { data, provenance } = await writeItemSet({
    analytics,
    country: first.country,
    data: tables,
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
    targetLanguage: first.targetLanguage,
    usedTitles,
  });

  return prepareWrittenItemSet({
    examBlueprintId: first.exam?.blueprintId ?? null,
    format,
    language: first.language,
    optionCount: format === "multipleChoice" ? (first.exam?.optionCount ?? null) : null,
    optionLanguage: first.targetLanguage,
    provenance,
    skillIds: skills.map((skill) => skill.id),
    tables,
    written: data,
  });
}

export async function prepareItemSet({
  analytics,
  target,
  workflowRunId,
  goalId,
  wait = "later",
}: ItemSetWrite & { goalId?: string; wait?: CallWait }): Promise<boolean> {
  const [first] = target.skills;

  if (!first) {
    return false;
  }

  const context = toContentAnalytics({ analytics, scope: first, workflowRunId });
  const count = goalId ? target.skills.length : QUESTIONS_PER_SET[target.format];
  const tables = await readItemSetData({ analytics, target, wait, workflowRunId });

  const written = await writeItemSetStep({
    analytics: context,
    count,
    first,
    goalId,
    tables,
    target,
    wait,
  });

  const set =
    goalId && written
      ? await screenMockSet({ goalId, set: written, wait, workflowRunId })
      : written;

  const setId = await storeKeyCheckedItemSet({ analytics: context, set, wait });

  return setId !== null;
}
