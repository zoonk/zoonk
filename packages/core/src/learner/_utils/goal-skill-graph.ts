import "server-only";
import { type PlanItem, type TransactionClient, prisma } from "@zoonk/db";
import { isUuid } from "@zoonk/utils/uuid";
import { readDatabaseFacts } from "../../_utils/read-database-facts";
import { loadListeningSkillIds } from "../../exams/listening/listening-skills";
import { getFoundationSkillIds } from "../../plans/path/graph-areas";
import { type PlanGraph, parsePlanGraph } from "../../plans/path/plan-state";
import { type PlacementSkill } from "../placement/placement-graph";
import {
  type SkillEntry,
  getTopicAreaId,
  listRemovedSkillIds,
  unique,
} from "./goal-plan-projection";
import { type GoalPlanSource, type PlanItemRow } from "./goal-plan-source";
import {
  type PlanRead,
  getLibrarySource,
  listMemberSkillIds,
  loadPlanEntries,
} from "./plan-entries";
import {
  type LibrarySource,
  readChapterTitles,
  readSkillEdges,
  readSkillLevels,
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

export type GoalPlan = {
  items: GoalPlanItem[];
  /** Its lessons are played on an instrument, which no written question can test. */
  playsInstrument?: boolean;
  skills: GoalSkillNode[];
};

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
  const memberSkillIds = listMemberSkillIds({ entries, graph, membersOf, survivorOf });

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
    playsInstrument: graph.courseOutline?.instrument !== undefined,
    skills: entries.map((entry, order) => ({
      areaId: entry.areaId,
      areaTitle: titles.get(entry.areaId) ?? "",
      band: bandOf.get(entry.skillId) ?? null,
      foundation: foundations.has(entry.skillId),
      id: entry.skillId,
      memberSkillIds: memberSkillIds.get(entry.skillId) ?? [entry.skillId],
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
