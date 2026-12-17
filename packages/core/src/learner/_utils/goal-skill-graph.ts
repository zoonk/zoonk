import "server-only";
import { type PlanItem, type TransactionClient, prisma } from "@zoonk/db";
import { isUuid } from "@zoonk/utils/uuid";
import { readDatabaseFacts } from "../../_utils/read-database-facts";
import { loadListeningSkillIds } from "../../exams/listening/listening-skills";
import { getFoundationSkillIds, getSkillArea } from "../../plans/path/graph-areas";
import { LEARN_KINDS } from "../../plans/path/plan-item-rules";
import { type PlanGraph, parsePlanGraph, parsePlanSettings } from "../../plans/path/plan-state";
import { type PlacementSkill } from "../placement/placement-graph";
import {
  type ItemSkillRows,
  type SkillEntry,
  expandItems,
  firstPerSkill,
  getTopicAreaId,
  listRemovedSkillIds,
  toGraphEntries,
  unique,
} from "./goal-plan-projection";
import { type GoalPlanSource, type PlanItemRow, loadSavedGoalPlanSource } from "./goal-plan-source";
import {
  type LibrarySource,
  readChapterTitles,
  readItemSkillRows,
  readSkillEdges,
  readSkillLevels,
  readSurvivorOf,
} from "./plan-library-rows";

export { type GoalPlanSource } from "./goal-plan-source";

/** memberSkillIds includes finer lesson skills on which learner answers are recorded. */
export type GoalSkillNode = PlacementSkill & {
  areaId: string;
  areaTitle: string;
  topicTitle?: string;
  memberSkillIds: string[];
  /** In a subject the learner took out of the plan; its lessons stay in the plan's history. */
  removed: boolean;
};

export type GoalPlanItem = Pick<PlanItem, "chapterId" | "id" | "status"> & { skillIds: string[] };

export type GoalPlan = { items: GoalPlanItem[]; skills: GoalSkillNode[] };

function loadItemSkills(
  items: readonly PlanItemRow[],
  from: LibrarySource,
): Promise<ItemSkillRows> {
  return readItemSkillRows(
    {
      chapterIds: unique(
        items.filter((item) => !item.lessonId && !item.skillId).map((item) => item.chapterId),
      ),
      lessonIds: unique(items.map((item) => item.lessonId)),
    },
    from,
  );
}

type MemberEntry = { memberId: string; skillId: string };

function toMemberEntries({
  items,
  skills,
}: {
  items: readonly PlanItemRow[];
  skills: ItemSkillRows;
}): MemberEntry[] {
  const byLesson = Map.groupBy(skills.lessonSkills, (row) => row.lessonId);

  return items.flatMap((item) => {
    const { lessonId, skillId } = item;

    return skillId && lessonId
      ? (byLesson.get(lessonId) ?? []).map((row) => ({ memberId: row.skillId, skillId }))
      : [];
  });
}

export async function loadAreaTitles({
  entries,
  from,
  graph,
  items,
}: {
  entries: readonly SkillEntry[];
  from: LibrarySource;
  graph: PlanGraph;
  items: readonly PlanItemRow[];
}): Promise<Map<string, string>> {
  const chapterIds = unique(entries.map((entry) => entry.areaId)).filter((id) => isUuid(id));
  const chapters = await readChapterTitles(chapterIds, from);

  const topics = graph.skills.map((skill): [string, string] => [
    getTopicAreaId(skill.skillId),
    skill.name,
  ]);

  const snapshots = items
    .filter((item) => item.kind === "chapter" && item.chapterId)
    .map((item): [string, string] => [item.chapterId ?? "", item.titleSnapshot]);

  return new Map([
    ...topics,
    ...snapshots,
    ...chapters.map((chapter): [string, string] => [chapter.id, chapter.title]),
  ]);
}

function toLeftOutEntries({
  graph,
  planned,
  settings,
}: {
  graph: unknown;
  planned: readonly SkillEntry[];
  settings: unknown;
}): SkillEntry[] {
  const parsed = parsePlanGraph(graph);
  const skipped = new Set(parsePlanSettings(settings).skippedAreas);
  const plannedIds = new Set(planned.map((entry) => entry.skillId));

  return toGraphEntries(graph).filter((entry, index) => {
    const skill = parsed.skills[index];

    return (
      skill !== undefined && !plannedIds.has(entry.skillId) && !skipped.has(getSkillArea(skill))
    );
  });
}

function toMemberSkillIds(skillId: string, membersOf: ReadonlyMap<string, MemberEntry[]>) {
  return unique([skillId, ...(membersOf.get(skillId) ?? []).map((member) => member.memberId)]);
}

type PlanRead = {
  goalId: string;
  /** A GET's reads take the Library's rows from shared caches (see `LibrarySource`). */
  sharedLibrary?: boolean;
  source?: GoalPlanSource;
  tx?: TransactionClient;
  withLeftOut: boolean;
};

function getLibrarySource({ sharedLibrary, tx = prisma }: PlanRead): LibrarySource {
  return sharedLibrary ? "shared" : tx;
}

async function loadPlanEntryRows(input: PlanRead) {
  const { goalId, source, withLeftOut, tx = prisma } = input;
  const saved = source ?? (await loadSavedGoalPlanSource(goalId, tx));

  if (!saved) {
    return null;
  }

  // A unit's closer names its chapter and teaches nothing.
  const plan = { ...saved, items: saved.items.filter((item) => LEARN_KINDS.has(item.kind)) };

  const itemSkills = await loadItemSkills(plan.items, getLibrarySource(input));

  const itemEntries = expandItems({
    graph: parsePlanGraph(plan.graph),
    items: plan.items,
    skills: itemSkills,
  });

  const planned = itemEntries.length > 0 ? itemEntries : toGraphEntries(plan.graph);

  const leftOut = withLeftOut
    ? toLeftOutEntries({ graph: plan.graph, planned, settings: plan.settings })
    : [];

  return { allEntries: [...planned, ...leftOut], itemSkills, plan };
}

/** Returns null without a plan and resolves merged skills to their survivors. */
export async function loadPlanEntries(input: PlanRead) {
  const loaded = await loadPlanEntryRows(input);

  if (!loaded) {
    return null;
  }

  const members = toMemberEntries({ items: loaded.plan.items, skills: loaded.itemSkills });

  const survivorOf = await readSurvivorOf(
    unique([
      ...parsePlanGraph(loaded.plan.graph).skills.map((skill) => skill.skillId),
      ...loaded.allEntries.map((entry) => entry.skillId),
      ...members.flatMap((entry) => [entry.memberId, entry.skillId]),
    ]),
    getLibrarySource(input),
  );

  const allEntries = loaded.allEntries.map((entry) => ({
    ...entry,
    skillId: survivorOf(entry.skillId),
  }));

  const survivingMembers = members.map((entry) => ({
    memberId: survivorOf(entry.memberId),
    skillId: survivorOf(entry.skillId),
  }));

  return {
    ...loaded,
    allEntries,
    entries: firstPerSkill(allEntries),
    membersOf: Map.groupBy(survivingMembers, (entry) => entry.skillId),
    survivorOf,
  };
}

async function loadPlan(input: PlanRead): Promise<GoalPlan> {
  const loaded = await loadPlanEntries(input);
  const from = getLibrarySource(input);

  if (!loaded) {
    return { items: [], skills: [] };
  }

  const { allEntries, entries, membersOf, plan, survivorOf } = loaded;
  const skillIds = entries.map((entry) => entry.skillId);

  const graph = parsePlanGraph(plan.graph);

  const [titles, edges, bands] = await readDatabaseFacts(
    from === "shared" ? prisma : from,
    () => loadAreaTitles({ entries, from, graph, items: plan.items }),
    () => readSkillEdges(skillIds, from),
    () => readSkillLevels(skillIds, from),
  );

  const names = new Map(graph.skills.map((skill) => [skill.skillId, skill.name]));

  // A planned skill merged since keeps the answers and mistakes recorded on it with its survivor.
  const merged = Map.groupBy(
    graph.skills.map(({ skillId }) => skillId).filter((skillId) => survivorOf(skillId) !== skillId),
    (skillId) => survivorOf(skillId),
  );

  const sections = new Map(graph.skills.map((skill) => [skill.skillId, skill.area]));

  const removed = listRemovedSkillIds({
    entries: allEntries,
    graph,
    settings: plan.settings,
    survivorOf,
  });

  const prerequisites = new Map(
    [...Map.groupBy(edges, (edge) => edge.skillId)].map(([skillId, list]) => [
      skillId,
      list.map((edge) => edge.prerequisiteId),
    ]),
  );

  const foundations = getFoundationSkillIds({ graph, prerequisites });
  const itemEntries = Map.groupBy(allEntries, (entry) => entry.planItemId);

  const bandOf = new Map(bands.map((skill) => [skill.id, skill.level]));

  const itemSections = new Map(
    allEntries.flatMap((entry) => {
      const section = sections.get(entry.skillId);
      return section && entry.planItemId ? [[entry.planItemId, section] as const] : [];
    }),
  );

  return {
    items: plan.items.map((item) => ({
      chapterId: item.chapterId,
      id: item.id,
      skillIds: unique((itemEntries.get(item.id) ?? []).map((entry) => entry.skillId)),
      status: item.status,
    })),
    skills: entries.map((entry, order) => ({
      areaId: entry.areaId,
      areaTitle: titles.get(entry.areaId) ?? "",
      band: bandOf.get(entry.skillId) ?? null,
      foundation: foundations.has(entry.skillId),
      id: entry.skillId,
      memberSkillIds: unique([
        ...toMemberSkillIds(entry.skillId, membersOf),
        ...(merged.get(entry.skillId) ?? []),
      ]),
      order,
      prerequisiteIds: prerequisites.get(entry.skillId) ?? [],
      removed: removed.has(entry.skillId),
      round: entry.round,
      sectionTitle: sections.get(entry.skillId) ?? itemSections.get(entry.planItemId) ?? null,
      topicTitle: names.get(entry.skillId),
    })),
  };
}

export function getSkillOwners(
  skills: readonly Pick<GoalSkillNode, "id" | "memberSkillIds">[],
): Map<string, string> {
  return new Map([
    ...skills
      .toReversed()
      .flatMap((skill) => skill.memberSkillIds.map((id): [string, string] => [id, skill.id])),
    ...skills.map((skill): [string, string] => [skill.id, skill.id]),
  ]);
}

/** GETs pass sharedLibrary; writes must use fresh Library reads. */
export function loadGoalPlan(
  goalId: string,
  source?: GoalPlanSource,
  { sharedLibrary = false, tx }: { sharedLibrary?: boolean; tx?: TransactionClient } = {},
): Promise<GoalPlan> {
  return loadPlan({ goalId, sharedLibrary, source, tx, withLeftOut: false });
}

async function loadTextTestPlan({ goalId, withLeftOut, tx = prisma }: PlanRead): Promise<GoalPlan> {
  const [plan, listening] = await readDatabaseFacts(
    tx,
    () => loadPlan({ goalId, tx, withLeftOut }),
    () => loadListeningSkillIds(goalId, tx),
  );

  return { ...plan, skills: plan.skills.filter((skill) => !listening.has(skill.id)) };
}

/** Includes left-out graph skills for placement, but excludes listening-only skills that text questions cannot test. */
export function loadPlacementPlan(
  goalId: string,
  tx: TransactionClient = prisma,
): Promise<GoalPlan> {
  return loadTextTestPlan({ goalId, tx, withLeftOut: true });
}

/** Includes course topics beyond the laid-out lessons, using the saved plan on render paths. */
export function loadCoursePlacementPlan(
  goalId: string,
  { source, tx }: { source?: GoalPlanSource; tx?: TransactionClient } = {},
): Promise<GoalPlan> {
  return loadPlan({ goalId, sharedLibrary: source !== undefined, source, tx, withLeftOut: true });
}

/** Preserves plan order. */
export async function loadGoalSkillIds(
  goalId: string,
  tx: TransactionClient = prisma,
): Promise<string[]> {
  const plan = await loadGoalPlan(goalId, undefined, { tx });
  return plan.skills.map((skill) => skill.id);
}

/**
 * A goal's mistakes are the ones on its skills and their finer lesson skills, outside the subjects
 * the learner took out. They're kept, so they return if the subject does.
 */
export function getMistakeSkillIds(
  skills: readonly Pick<GoalSkillNode, "memberSkillIds" | "removed">[],
): string[] {
  return unique(skills.filter((skill) => !skill.removed).flatMap((skill) => skill.memberSkillIds));
}

export async function loadGoalMistakeSkillIds(goalId: string): Promise<string[]> {
  const plan = await loadGoalPlan(goalId);
  return getMistakeSkillIds(plan.skills);
}
