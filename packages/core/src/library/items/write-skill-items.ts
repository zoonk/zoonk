import { type CallWait, chooseServiceTier } from "@zoonk/ai/provider-options";
import {
  type GenerateItemsParams,
  type ItemDrawing,
  generateItems,
} from "@zoonk/ai/tasks/items/generate-items";
import { type DrawingRequest, type GeneratedItem } from "@zoonk/ai/tasks/items/item-schemas";
import {
  type PlacementSkillItems,
  generatePlacementItems,
} from "@zoonk/ai/tasks/items/placement-items";
import "server-only";
import { type CourseLevel, db, foundRow } from "@zoonk/db";
import { type MockWritingSkill } from "../../exams/mocks/prepare-mock-questions";
import { type PlacementQuickFormat } from "../../learner/placement/placement-quick-format";
import { type PlacementItemPick, isTapWorthStoring } from "../../lookahead/placement-item-skills";
import { loadSkillDataTables } from "../data-tables/load-data-tables";
import { type ContentAnalytics, toContentAnalytics } from "../generation/content-analytics";
import { type WritingPick, getExam } from "./exam-format-pick";
import { FIELD_ITEMS_PER_SKILL, type FieldItemTarget } from "./field-items";
import { type ItemGuideline } from "./item-guideline";
import { drawGeneratedItems } from "./item-visuals";
import { ITEM_WRITING_SKILL_SELECT, type ItemWritingSkill } from "./item-writing-skill";
import { type PlacementSkillWrite } from "./placement-item-batches";
import { getItemSituation } from "./used-situations";

async function writeSkillItems({
  analytics,
  skill,
  workflowRunId,
  batchSkillIds,
  ...params
}: WriteContext &
  Omit<
    GenerateItemsParams,
    "analytics" | "skill" | "country" | "language" | "data" | "practitioner" | "targetLanguage"
  > & {
    skill: Omit<ItemWritingSkill, "targetLanguage"> & {
      example?: string | null;
      targetLanguage?: string | null;
    };
    batchSkillIds?: string[];
  }) {
  const tables = await loadSkillDataTables(batchSkillIds ?? [skill.id]);

  const { data, provenance } = await generateItems({
    ...params,
    analytics: toContentAnalytics({ analytics, scope: skill, workflowRunId }),
    country: skill.country,
    data: tables,
    language: skill.language,
    practitioner: skill.audience === "practitioner",
    skill: {
      description: skill.description,
      name: skill.name,
      ...("example" in skill && { example: skill.example }),
    },
    ...("targetLanguage" in skill && { targetLanguage: skill.targetLanguage }),
  });

  return {
    items: drawGeneratedItems({ items: data.items, tables }),
    provenance,
    requests: data.requests,
  };
}

export type ExamFormatWrite = {
  mock?: MockWritingSkill;
  analytics?: ContentAnalytics;
  guideline: ItemGuideline | null;
  pick: WritingPick;
  /** Written for a Review or a fight: the exam's kind of question, answered in about a minute. */
  review?: boolean;
  workflowRunId: string;
};

export type WrittenItems = Awaited<ReturnType<typeof generateItems>>;

function getPurpose({ mock, review }: Pick<ExamFormatWrite, "mock" | "review">) {
  if (mock) {
    return "mock";
  }

  return review ? "review" : "practice";
}

/** A first call, or with `drawing` the questions it asked to show with a drawing of one family. */
export async function writeExamFormatItems({
  analytics,
  count,
  drawing,
  guideline,
  pick,
  mock,
  review = false,
  wait,
  workflowRunId,
}: ExamFormatWrite & { count: number; drawing?: ItemDrawing; wait: CallWait }): Promise<{
  items: GeneratedItem[];
  provenance: WrittenItems["provenance"];
  requests: DrawingRequest[];
}> {
  const { entry, format, select } = pick.answerFormat;
  const exam = getExam(pick);
  const { skill } = pick;

  const {
    items: drawn,
    provenance,
    requests,
  } = await writeSkillItems({
    analytics,
    count,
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
    level: skill.level ?? "intermediate",
    purpose: getPurpose({ mock, review }),
    serviceTier: chooseServiceTier({ wait }),
    skill,
    sources: guideline?.sources,
    usedSituations: skill.usedSituations,
    workflowRunId,
  });

  const items = mock
    ? drawn.filter(
        (item) => item.format !== "typed" || item.acceptedAnswers.some((answer) => answer.trim()),
      )
    : drawn;

  return { items, provenance, requests };
}

export type FieldItemsWrite = {
  analytics?: ContentAnalytics;
  target: FieldItemTarget;
  workflowRunId: string;
};

/** A first call, or with `drawing` the questions it asked to show with a drawing of one family. */
export async function writeFieldItems({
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
  const { field, skill, usedSituations } = target;

  return writeSkillItems({
    analytics,
    count: FIELD_ITEMS_PER_SKILL,
    drawing,
    field,
    format: "multipleChoice",
    level: skill.level ?? "beginner",
    skill,
    sources: guideline?.sources,
    usedSituations,
    workflowRunId,
  });
}

/** A placement question decides whether a learner skips lessons, so it's written at high reasoning. */
const PLACEMENT_REASONING = "high";

export type WriteContext = { analytics?: ContentAnalytics; workflowRunId: string };

export type PlacementProvenance = Awaited<ReturnType<typeof generatePlacementItems>>["provenance"];

export type PlacementSkillBatch = PlacementSkillWrite<PlacementItemPick>[];

export type PlacementBatch = WriteContext & {
  quickFormat: PlacementQuickFormat;
  skills: PlacementSkillBatch;
  wait?: CallWait;
};

type BatchSources = { sources?: string | null };

/** Null for a batch without skills; otherwise each skill's questions in the batch's order. */
export async function writePlacementBatch({
  analytics,
  quickFormat,
  skills,
  sources,
  wait = "soon",
  workflowRunId,
}: PlacementBatch & BatchSources): Promise<{
  items: PlacementSkillItems[];
  provenance: PlacementProvenance;
} | null> {
  const [first] = skills;

  if (!first) {
    return null;
  }

  const tables = await loadSkillDataTables(skills.map((skill) => skill.id));

  const { data, provenance } = await generatePlacementItems({
    analytics: toContentAnalytics({ analytics, scope: first, workflowRunId }),
    country: first.country,
    data: tables,
    examFormat: first.exam,
    language: first.language,
    practitioner: first.audience === "practitioner",
    quickFormat,
    serviceTier: chooseServiceTier({ wait }),
    skills: skills.map((skill) => ({
      description: skill.description,
      level: skill.level ?? "beginner",
      name: skill.name,
      quickCount: skill.quickCount,
      tapCount: skill.tapCount,
      usedSituations: skill.usedSituations,
    })),
    sources,
    targetLanguage: first.targetLanguage,
  });

  const items = data.skills.map(({ quick, requests, taps }) => ({
    quick: drawGeneratedItems({ items: quick, tables }),
    requests,
    taps: drawGeneratedItems({ items: taps, tables }).filter((item) => isTapWorthStoring(item)),
  }));

  return { items, provenance };
}

/**
 * The quick questions a batch asked to show with a drawing, for one skill and family. It reads the
 * batch's tables, which the batch's storage checks its drawings against.
 */
export async function writePlacementDrawing({
  analytics,
  batchSkillIds,
  drawing,
  quickFormat,
  skill,
  sources,
  wait = "soon",
  workflowRunId,
}: WriteContext &
  BatchSources & {
    batchSkillIds: string[];
    drawing: ItemDrawing;
    quickFormat: PlacementQuickFormat;
    skill: PlacementSkillBatch[number];
    wait?: CallWait;
  }): Promise<{ items: GeneratedItem[]; provenance: PlacementProvenance }> {
  const { items, provenance } = await writeSkillItems({
    analytics,
    batchSkillIds,
    drawing,
    examFormat: skill.exam,
    format: quickFormat,
    level: skill.level ?? "beginner",
    reasoning: PLACEMENT_REASONING,
    serviceTier: chooseServiceTier({ wait }),
    skill,
    sources,
    typical: skill.quickCount === 1,
    usedSituations: skill.usedSituations,
    workflowRunId,
  });

  return { items, provenance };
}

export async function writeTestItems({
  count,
  drawing,
  skillId,
  analytics,
  workflowRunId,
  level,
}: WriteContext & { count: number; drawing?: ItemDrawing; skillId: string; level: CourseLevel }) {
  const [skill, existing] = await Promise.all([
    db.query.skills
      .findFirst({
        ...ITEM_WRITING_SKILL_SELECT,
        where: {
          id: skillId,
          organizationId: { isNull: true },
          ownerId: { isNull: true },
          visibility: "public",
        },
      })
      .then(foundRow),

    db.query.items.findMany({
      columns: { content: true },
      where: {
        OR: [{ field: { isNull: true } }, { heldFor: "test" }],
        examBlueprintId: { isNull: true },
        organizationId: { isNull: true },
        skillId,
        teamOnly: false,
      },
      with: { set: { columns: { content: true } } },
    }),
  ]);

  const usedSituations = existing.flatMap((item) => getItemSituation(item) ?? []);

  const written = await writeSkillItems({
    analytics,
    count,
    drawing,
    format: "multipleChoice",
    level,
    purpose: "mock",
    skill,
    usedSituations,
    workflowRunId,
  });

  return {
    items: written.items.filter((item) => item.format === "multipleChoice" && !item.image),
    language: skill.language,
    provenance: written.provenance,
    requests: written.requests,
  };
}
