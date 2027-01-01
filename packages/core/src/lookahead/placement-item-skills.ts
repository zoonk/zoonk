import "server-only";
import { type GeneratedItem } from "@zoonk/ai/tasks/items/item-schemas";
import { type Filter, type Goal, type ItemFormat, type TransactionClient, db } from "@zoonk/db";
import { toListeningExam } from "../exams/listening/listening-exam";
import { getListeningSkillIds } from "../exams/listening/listening-skills";
import {
  LOW_GUESS_ANSWERS_TO_SKIP,
  isLowGuessTap,
  isQuickChoice,
} from "../learner/_utils/placement-guess-rate";
import { readCourseProbes } from "../learner/placement/_utils/course-placement-bank";
import {
  asksUnseenQuestions,
  wantsPlacementQuestions,
} from "../learner/placement/focus-test-state";
import { getKnownSubjects, getOwnLevel } from "../learner/placement/placement-contract";
import { pickPlacementItemSkillIds } from "../learner/placement/placement-item-picks";
import { isOwnMaterialTest } from "../learner/placement/placement-material";
import {
  type PlacementQuickFormat,
  getPlacementQuickFormat,
} from "../learner/placement/placement-quick-format";
import { getWritingSkillIds } from "../learner/writing-skills";
import { type ContentOwner } from "../library/_utils/content-organization";
import { fitsExamChoice, fitsExamOptions } from "../library/exams/exam-choice-format";
import { WITH_EXAM } from "../library/exams/exam-reading";
import {
  type LearnerExamBlueprint,
  readLearnerExamContent,
  toLearnerExamGoal,
} from "../library/exams/words/learner-exam";
import { getItemAudienceFilter } from "../library/items/item-field";
import {
  ITEM_WRITING_SKILL_SELECT,
  type ItemWritingSkill,
} from "../library/items/item-writing-skill";
import { loadQuestionBank } from "../library/items/load-question-bank";
import { type QuestionBank, getQuestionOwner } from "../library/items/question-bank";
import { loadUsedSituations } from "../library/items/used-situations";
import { loadSkillPrerequisites } from "../library/skills/skill-prerequisites";
import { parsePlanGraph, parsePlanSettings } from "../plans/path/plan-state";
import { type PlacementChoice, type PlacementItemExam, getPickingExam } from "./item-exam";

export type PlacementItemSkill = ItemWritingSkill & {
  exam: PlacementItemExam | null;
  /** Openings of every question the goal's learner can be served for the skill, so new cases do not repeat one under other names. */
  usedSituations: string[];
};

type PickingGoal = Pick<Goal, "details" | "kind"> & {
  examBlueprint: LearnerExamBlueprint | null;
  plan: { graph: unknown; settings: unknown } | null;
};

async function readPickedSkillIds({
  forPlacement,
  goal,
  nonObjectiveSkillIds,
  skillIds,
}: {
  forPlacement: boolean;
  goal: PickingGoal | null;
  nonObjectiveSkillIds: ReadonlySet<string>;
  skillIds?: string[];
}): Promise<string[]> {
  // A language's level test asks from its pair's own bank.
  if (forPlacement && goal && (goal.kind === "language" || !wantsPlacementQuestions(goal))) {
    return [];
  }

  if (skillIds) {
    return [...new Set(skillIds)].filter((skillId) => !nonObjectiveSkillIds.has(skillId));
  }

  const graph = parsePlanGraph(goal?.plan?.graph);

  return pickPlacementItemSkillIds({
    everySkill: isOwnMaterialTest(goal?.examBlueprint ?? null),
    focusAreas: parsePlanSettings(goal?.plan?.settings).focusAreas,
    graph,
    knownAreas: goal ? getKnownSubjects(goal) : [],
    listeningSkillIds: nonObjectiveSkillIds,
    ownLevel: goal ? getOwnLevel({ goal }) : null,
    prerequisites: await loadSkillPrerequisites(graph.skills.map((skill) => skill.skillId)),
  });
}

/** `tap` is a low-guess tap question (`isLowGuessTap`): match pairs, an order or a select-all. */
export type PlacementItemFormat = PlacementQuickFormat | "tap";

export type PlacementItemPick = PlacementItemSkill & {
  contentOwner: ContentOwner;
  needsQuick: boolean;
  tapsNeeded: number;
};

export type PlacementItemPicks = {
  prioritySkillIds: string[];
  quickFormat: PlacementQuickFormat;
  skills: PlacementItemPick[];
};

/** The writer asks for these shapes, but only one a blind guess rarely passes can confirm a skill. */
export function isTapWorthStoring(item: GeneratedItem): boolean {
  return isLowGuessTap({
    content: item.format === "multipleChoice" ? { ...item, select: "all" } : item,
    format: item.format,
  });
}

/** A select-all multiple-choice question is a tap question, never a quick one. */
function isQuickChoiceOrStatement(item: SkillItem): boolean {
  return item.format === "trueFalse" || isQuickChoice(item);
}

function isQuickFormat(format: PlacementItemFormat): format is PlacementQuickFormat {
  return format !== "tap";
}

type SkillItem = { content: unknown; examBlueprintId: string | null; format: ItemFormat };

type SkillRow = Omit<PlacementItemSkill, "exam" | "usedSituations"> & { items: SkillItem[] };

/** Questions incompatible with the goal's current format or option count do not satisfy coverage. */
function toPick({
  bank,
  coversQuick,
  coversTap,
  exam,
  quickNeeded,
  row,
  writesQuick,
  writesTaps,
}: {
  bank: QuestionBank;
  coversQuick: (item: SkillItem) => boolean;
  coversTap: (item: SkillItem) => boolean;
  exam: PlacementItemExam | null;
  quickNeeded: number;
  row: SkillRow;
  writesQuick: boolean;
  writesTaps: boolean;
}): Omit<PlacementItemPick, "usedSituations"> | null {
  const needsQuick =
    writesQuick && row.items.filter((item) => coversQuick(item)).length < quickNeeded;

  const tapsNeeded = writesTaps
    ? Math.max(0, LOW_GUESS_ANSWERS_TO_SKIP - row.items.filter((item) => coversTap(item)).length)
    : 0;

  if (!needsQuick && tapsNeeded === 0) {
    return null;
  }

  return {
    audience: row.audience,
    contentOwner: getQuestionOwner(bank, row.id),
    country: row.country,
    description: row.description,
    exam,
    id: row.id,
    language: row.language,
    level: row.level,
    name: row.name,
    needsQuick,
    ownerId: row.ownerId,
    tapsNeeded,
    targetLanguage: row.targetLanguage,
    visibility: row.visibility,
  };
}

function getNonObjectiveSkillIds(
  goal: (PickingGoal & Parameters<typeof toListeningExam>[0]) | null,
) {
  const graph = parsePlanGraph(goal?.plan?.graph);

  const blueprintStructure = goal?.examBlueprint
    ? readLearnerExamContent(goal.examBlueprint).structure
    : null;

  return new Set([
    ...(goal ? getListeningSkillIds({ exam: toListeningExam(goal), graph }) : []),
    ...getWritingSkillIds({ graph, structure: blueprintStructure }),
  ]);
}

async function loadPickingGoal(goalId: string, client: TransactionClient = db) {
  const stored = await client.query.goals.findFirst({
    columns: {
      details: true,
      examBlueprintId: true,
      id: true,
      kind: true,
      language: true,
      primaryCourseId: true,
      targetLanguage: true,
      userId: true,
    },
    where: { id: goalId },
    with: {
      examBlueprint: { with: WITH_EXAM },
      plan: { columns: { graph: true, settings: true } },
    },
  });

  return stored ? toLearnerExamGoal(stored, client, "store") : null;
}

/** The goal's listening and written-exam skills, which no question written on demand can ask. */
export async function loadNonObjectiveSkillIds(goalId: string, client?: TransactionClient) {
  return getNonObjectiveSkillIds(await loadPickingGoal(goalId, client));
}

function getUnansweredFilter({
  exceptAnswered,
  forPlacement,
  goal,
}: {
  exceptAnswered: boolean;
  forPlacement: boolean;
  goal: Pick<Goal, "details" | "userId"> | null;
}) {
  if (goal && (exceptAnswered || (forPlacement && asksUnseenQuestions(goal)))) {
    return { NOT: { attempts: { userId: goal.userId } } } satisfies Filter<"items">;
  }

  return {} satisfies Filter<"items">;
}

async function loadPlacementPicks({
  forPlacement,
  goalId,
  skillIds,
}: {
  forPlacement: boolean;
  goalId: string;
  skillIds?: string[];
}) {
  const goal = await loadPickingGoal(goalId);
  const nonObjectiveSkillIds = getNonObjectiveSkillIds(goal);

  const course = goal?.kind === "learn" && forPlacement;

  const bank = await loadQuestionBank({ goal, graph: parsePlanGraph(goal?.plan?.graph) });
  const probes = course && wantsPlacementQuestions(goal) ? await readCourseProbes(goal) : null;

  const picked =
    !skillIds && probes
      ? probes.ids
      : await readPickedSkillIds({ forPlacement, goal, nonObjectiveSkillIds, skillIds });

  return { bank, course, goal, picked, probes };
}

/** Workflow bridge: goalId must come from the authenticated boundary. formats narrows generation; exceptAnswered excludes seen questions from coverage. */
export async function pickPlacementItemSkills({
  choice,
  exceptAnswered = false,
  forPlacement = false,
  formats,
  goalId,
  quickNeeded = 1,
  skillIds,
}: {
  choice?: PlacementChoice;
  /** Questions the goal's learner already answered don't count: they won't be asked again. */
  exceptAnswered?: boolean;
  /** Only placement respects an explicit placement skip; tests and practice may still request questions. Placement writes tap questions unless `formats` says otherwise. */
  forPlacement?: boolean;
  formats?: readonly PlacementItemFormat[];
  goalId: string;
  /** Required quick-question count before skipping a covered skill; excludes confirming questions. */
  quickNeeded?: number;
  skillIds?: string[];
}): Promise<PlacementItemPicks> {
  const { bank, goal, course, picked, probes } = await loadPlacementPicks({
    forPlacement,
    goalId,
    skillIds,
  });

  const blueprint = goal?.examBlueprint ?? null;
  const writesQuick = !course && (!formats || formats.some((format) => isQuickFormat(format)));
  const writesTaps = formats ? formats.includes("tap") : forPlacement;

  /**
   * Placement and tap questions ask whether the learner has the skill, not the exam's format, so
   * they're general ones every course and exam teaching the skill shares. Mocks, test-outs and
   * challenges ask their own formats.
   */
  const general = forPlacement || !writesQuick;

  const {
    choices,
    exam,
    formats: structure,
  } = general ? { choices: [], exam: null, formats: null } : getPickingExam({ choice, goal });

  const fits = (item: SkillItem) =>
    formats ? fitsExamOptions({ choices, item }) : fitsExamChoice({ choices, item });

  /** Without asked formats, an exam writes its own questions even where general ones exist. */
  const ownExamOnly = Boolean(exam && !formats);

  const quickFormat =
    formats?.find((format) => isQuickFormat(format)) ?? getPlacementQuickFormat(structure);

  const fitsAudience = (item: SkillItem) =>
    !ownExamOnly || item.examBlueprintId === exam?.blueprintId;

  const coversQuick = (item: SkillItem) =>
    item.format === quickFormat &&
    isQuickChoiceOrStatement(item) &&
    fitsAudience(item) &&
    fits(item);

  const coversTap = (item: SkillItem) => isLowGuessTap(item) && fitsAudience(item);

  const skills = await db.query.skills.findMany({
    columns: ITEM_WRITING_SKILL_SELECT.columns,
    where: { id: { in: [...picked] } },
    with: {
      items: {
        columns: { content: true, examBlueprintId: true, format: true },
        where: {
          ...getItemAudienceFilter({ bank, examBlueprintId: blueprint?.id ?? null }),
          ...getUnansweredFilter({ exceptAnswered, forPlacement, goal }),
        },
      },
    },
  });

  const rules = { bank, coversQuick, coversTap, exam, writesQuick, writesTaps };

  const picks = picked
    .map((id) => skills.find((row) => row.id === id))
    .map((row) => (row ? toPick({ ...rules, quickNeeded, row }) : null))
    .filter((pick) => pick !== null);

  const usedSituations = await loadUsedSituations({
    bank,
    examBlueprintId: blueprint?.id,
    includeMockReserve: true,
    skillIds: picks.map((pick) => pick.id),
  });

  return {
    prioritySkillIds: probes?.prioritySkillIds ?? [],
    quickFormat,
    skills: picks.map((pick) => ({ ...pick, usedSituations: usedSituations.get(pick.id) ?? [] })),
  };
}

export async function readPlacementPlanRunId(goalId: string): Promise<string | null> {
  const plan = await db.query.plans.findFirst({ columns: { runId: true }, where: { goalId } });
  return plan?.runId ?? null;
}

export async function isPlacementPrepared(goalId: string): Promise<boolean> {
  const plan = await db.query.plans.findFirst({
    columns: { placementPreparedAt: true },
    where: { goalId },
  });

  return Boolean(plan?.placementPreparedAt);
}

export { recordPlacementPrepared } from "../learner/placement/_utils/record-placement-prepared";
