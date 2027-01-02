import { type CallWait } from "@zoonk/ai/provider-options";
import { toContentAnalytics } from "@zoonk/core/library/generation/content-analytics";
import { type KeyCheckedItem } from "@zoonk/core/library/items/check-item-keys";
import { type WritingPick, getExam } from "@zoonk/core/library/items/exam-format-pick";
import { type ItemSources } from "@zoonk/core/library/items/item-sources";
import { recordNumericWrite } from "@zoonk/core/library/items/numeric-skills";
import {
  type ExamFormatWrite,
  type WrittenItems,
  writeExamFormatItems,
} from "@zoonk/core/library/items/write-skill-items";
import {
  type ExamFormatPick,
  pickExamFormatSkills,
} from "@zoonk/core/lookahead/exam-format-skills";
import { startPictureChecks } from "../../images/start-picture-checks";
import { writeItemsWithDrawings } from "../item-drawings";
import { readItemSources } from "../read-item-sources";
import { checkMockOverlapStep } from "./check-mock-overlap-step";
import { checkItemKeysStep } from "./item-keys-step";
import { loadSkillDataTablesStep, saveItems } from "./store-items";

/** Enough of a skill's questions in one format for a week of practice and a mock. */
const EXAM_FORMAT_ITEMS_PER_SKILL = 4;

function getOptionCount(pick: WritingPick): number | null {
  return pick.answerFormat.format === "multipleChoice"
    ? (getExam(pick)?.optionCount ?? null)
    : null;
}

export async function pickExamFormatSkillsStep(goalId: string): Promise<ExamFormatPick[]> {
  "use step";

  return pickExamFormatSkills({ goalId });
}

async function writeExamFormatItemsStep(input: Parameters<typeof writeExamFormatItems>[0]) {
  "use step";
  return writeExamFormatItems(input);
}

async function storeExamFormatItemsStep({
  analytics,
  generated,
  items,
  pick,
  mock,
  provenance,
  sources,
  workflowRunId,
}: ExamFormatWrite & {
  generated: number;
  items: KeyCheckedItem[];
  provenance: WrittenItems["provenance"];
}): Promise<number> {
  const { entry, format, select } = pick.answerFormat;
  const { skill } = pick;
  const context = toContentAnalytics({ analytics, scope: skill, workflowRunId });

  const { count, unchecked } = await saveItems({
    analytics: context,
    entry: entry ?? undefined,
    examBlueprintId: getExam(pick)?.blueprintId ?? null,
    format,
    heldFor: mock ? "mock" : null,
    items,
    language: skill.language,
    optionCount: getOptionCount(pick),
    optionLanguage: skill.targetLanguage,
    provenance,
    select: select ?? undefined,
    skillId: skill.id,
    source: sources.source,
    tables: await loadSkillDataTablesStep([skill.id]),
  });

  // A skill with nothing to work out gets no numeric questions, so it's recorded and not asked again.
  await Promise.all([
    startPictureChecks({ analytics: context, assetIds: unchecked }),
    format === "numeric"
      ? recordNumericWriteStep({ created: count, generated, skillId: skill.id })
      : null,
  ]);

  return count;
}

export async function prepareSkillExamFormatItems({
  analytics,
  count = EXAM_FORMAT_ITEMS_PER_SKILL,
  pick,
  mock,
  review,
  sources: read,
  wait = "later",
  workflowRunId,
}: Omit<ExamFormatWrite, "sources"> & {
  count?: number;
  /** What the caller already read for the skill. */
  sources?: ItemSources;
  wait?: CallWait;
}): Promise<number> {
  const { skill } = pick;

  const sources =
    read ?? (await readItemSources({ analytics, skills: [skill], wait, workflowRunId }));

  const write = { analytics, mock, pick, review, sources, wait, workflowRunId };
  const first = await writeExamFormatItemsStep({ ...write, count });

  const written = await writeItemsWithDrawings({
    first,
    writeDrawing: (drawing) =>
      writeExamFormatItemsStep({ ...write, count: drawing.readings.length, drawing }),
  });

  const { kept } = await checkItemKeysStep({
    analytics: toContentAnalytics({ analytics, scope: skill, workflowRunId }),
    items: written.items,
    language: skill.language,
    ...(mock && { heldFor: "mock" }),
    optionCount: getOptionCount(pick),
    optionLanguage: skill.targetLanguage,
    select: pick.answerFormat.select ?? undefined,
    sources,
    wait,
  });

  const items = kept.map(({ item }) => item);

  const accepted = mock
    ? await checkMockOverlapStep({
        analytics: toContentAnalytics({ analytics, scope: skill, workflowRunId }),
        items,
        mock,
        wait,
      })
    : items;

  return storeExamFormatItemsStep({
    analytics,
    generated: written.items.length,
    items: accepted,
    mock,
    pick,
    provenance: written.provenance,
    sources,
    workflowRunId,
  });
}

async function recordNumericWriteStep(input: Parameters<typeof recordNumericWrite>[0]) {
  "use step";
  return recordNumericWrite(input);
}
