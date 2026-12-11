import { type CallWait, chooseServiceTier } from "@zoonk/ai/provider-options";
import { type ItemDrawing, generateItems } from "@zoonk/ai/tasks/items/generate-items";
import { type DrawingRequest, type GeneratedItem } from "@zoonk/ai/tasks/items/item-schemas";
import { type MockWritingSkill } from "@zoonk/core/exams/mocks/prepare-mock-questions";
import { loadSkillDataTables } from "@zoonk/core/library/data-tables/load-data-tables";
import { type KeyCheckedItem } from "@zoonk/core/library/items/check-item-keys";
import { createItems } from "@zoonk/core/library/items/create-items";
import { type ItemGuideline } from "@zoonk/core/library/items/item-guideline";
import { drawGeneratedItems } from "@zoonk/core/library/items/item-visuals";
import { recordNumericWrite } from "@zoonk/core/library/items/numeric-skills";
import {
  type ExamFormatPick,
  pickExamFormatSkills,
} from "@zoonk/core/lookahead/exam-format-skills";
import { type ContentAnalytics, toContentAnalytics } from "../../_shared/content-analytics";
import { startPictureChecks } from "../../images/start-picture-checks";
import { writeItemsWithDrawings } from "../item-drawings";
import { readItemGuideline } from "../read-item-guideline";
import { checkMockOverlapStep } from "./check-mock-overlap-step";
import { checkItemKeysStep } from "./item-keys-step";

/** Enough of a skill's questions in one format for a week of practice and a mock. */
const EXAM_FORMAT_ITEMS_PER_SKILL = 4;

type WritingPick = Omit<ExamFormatPick, "answerFormat"> & {
  answerFormat:
    | ExamFormatPick["answerFormat"]
    | { format: "trueFalse" | "typed"; entry: null; options: null; select: null };
};

type ExamFormatWrite = {
  mock?: MockWritingSkill;
  analytics?: ContentAnalytics;
  /** The guideline edition the skill's questions rest on (`readItemGuideline`). */
  guideline: ItemGuideline | null;
  pick: WritingPick;
  workflowRunId: string;
};

type WrittenItems = Awaited<ReturnType<typeof generateItems>>;

function getExam({ answerFormat, skill, style }: WritingPick) {
  return (
    skill.exam && {
      ...skill.exam,
      optionCount: answerFormat.options ?? skill.exam.optionCount,
      style: style ?? skill.exam.style,
    }
  );
}

function getOptionCount(pick: WritingPick): number | null {
  return pick.answerFormat.format === "multipleChoice"
    ? (getExam(pick)?.optionCount ?? null)
    : null;
}

export async function pickExamFormatSkillsStep(goalId: string): Promise<ExamFormatPick[]> {
  "use step";

  return pickExamFormatSkills({ goalId });
}

/** A first call, or with `drawing` the questions it asked to show with a drawing of one family. */
async function writeExamFormatItemsStep({
  analytics,
  count,
  drawing,
  guideline,
  pick,
  mock,
  wait,
  workflowRunId,
}: ExamFormatWrite & { count: number; drawing?: ItemDrawing; wait: CallWait }): Promise<{
  items: GeneratedItem[];
  provenance: WrittenItems["provenance"];
  requests: DrawingRequest[];
}> {
  "use step";

  const { entry, format, select } = pick.answerFormat;
  const exam = getExam(pick);
  const { skill } = pick;
  const tables = await loadSkillDataTables([skill.id]);

  const { data, provenance } = await generateItems({
    analytics: toContentAnalytics({ analytics, scope: skill, workflowRunId }),
    count,
    country: skill.country,
    data: tables,
    drawing,
    examFormat: exam
      ? {
          ...exam,
          entry,
          select,
          ...(mock && {
            style: [...new Set([mock.exam?.style, exam.style].filter(Boolean))].join(" "),
            wrongPenalty: mock.wrongPenalty,
          }),
        }
      : null,
    format,
    language: skill.language,
    level: skill.level ?? "intermediate",
    practitioner: skill.audience === "practitioner",
    purpose: mock ? "mock" : "practice",
    serviceTier: chooseServiceTier({ wait }),
    skill: { description: skill.description, name: skill.name },
    sources: guideline?.sources,
    targetLanguage: skill.targetLanguage,
    usedSituations: skill.usedSituations,
  });

  const drawn = drawGeneratedItems({ items: data.items, tables });

  const items = mock
    ? drawn.filter(
        (item) => item.format !== "typed" || item.acceptedAnswers.some((answer) => answer.trim()),
      )
    : drawn;

  return { items, provenance, requests: data.requests };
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
