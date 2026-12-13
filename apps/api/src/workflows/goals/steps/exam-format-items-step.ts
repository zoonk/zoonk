import { type CallWait } from "@zoonk/ai/provider-options";
import { loadSkillDataTables } from "@zoonk/core/library/data-tables/load-data-tables";
import { toContentAnalytics } from "@zoonk/core/library/generation/content-analytics";
import { type KeyCheckedItem } from "@zoonk/core/library/items/check-item-keys";
import { createItems } from "@zoonk/core/library/items/create-items";
import { type WritingPick, getExam } from "@zoonk/core/library/items/exam-format-pick";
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
import { readItemGuideline } from "../read-item-guideline";
import { checkMockOverlapStep } from "./check-mock-overlap-step";
import { checkItemKeysStep } from "./item-keys-step";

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
  guideline,
  items,
  pick,
  mock,
  provenance,
  workflowRunId,
}: ExamFormatWrite & {
  generated: number;
  items: KeyCheckedItem[];
  provenance: WrittenItems["provenance"];
}): Promise<number> {
  "use step";

  const { entry, format, select } = pick.answerFormat;
  const { skill } = pick;
  const context = toContentAnalytics({ analytics, scope: skill, workflowRunId });

  const { created, unchecked } = await createItems({
    analytics: context,
    entry: entry ?? undefined,
    examBlueprintId: getExam(pick)?.blueprintId ?? null,
    format,
    items,
    language: skill.language,
    mockOnly: Boolean(mock),
    optionCount: getOptionCount(pick),
    optionLanguage: skill.targetLanguage,
    provenance,
    select: select ?? undefined,
    skillId: skill.id,
    source: guideline?.source,
    tables: await loadSkillDataTables([skill.id]),
  });

  // A skill with nothing to work out gets no numeric questions, so it's recorded and not asked again.
  await Promise.all([
    startPictureChecks({ analytics: context, assetIds: unchecked }),
    format === "numeric"
      ? recordNumericWrite({ created: created.length, generated, skillId: skill.id })
      : null,
  ]);

  return created.length;
}

export async function prepareSkillExamFormatItems({
  analytics,
  count = EXAM_FORMAT_ITEMS_PER_SKILL,
  pick,
  mock,
  wait = "later",
  workflowRunId,
}: Omit<ExamFormatWrite, "guideline"> & { count?: number; wait?: CallWait }): Promise<number> {
  const { skill } = pick;
  const guideline = await readItemGuideline({ analytics, skills: [skill], wait, workflowRunId });
  const write = { analytics, guideline, mock, pick, wait, workflowRunId };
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
    ...(mock && { mockOnly: true }),
    optionCount: getOptionCount(pick),
    optionLanguage: skill.targetLanguage,
    select: pick.answerFormat.select ?? undefined,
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
    guideline,
    items: accepted,
    mock,
    pick,
    provenance: written.provenance,
    workflowRunId,
  });
}
