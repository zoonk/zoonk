import "server-only";
import { type TransactionClient, prisma } from "@zoonk/db";
import { getSkillArea } from "../../plans/path/graph-areas";
import { LEARN_KINDS } from "../../plans/path/plan-item-rules";
import { type PlanGraph, parsePlanGraph, parsePlanSettings } from "../../plans/path/plan-state";
import {
  type ItemSkillRows,
  type SkillEntry,
  expandItems,
  firstPerSkill,
  toGraphEntries,
  unique,
} from "./goal-plan-projection";
import { type GoalPlanSource, type PlanItemRow, loadSavedGoalPlanSource } from "./goal-plan-source";
import { type LibrarySource, readItemSkillRows, readSurvivorOf } from "./plan-library-rows";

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

export type PlanRead = {
  goalId: string;
  /** A GET's reads take the Library's rows from shared caches (see `LibrarySource`). */
  sharedLibrary?: boolean;
  source?: GoalPlanSource;
  tx?: TransactionClient;
  withLeftOut: boolean;
};

export function getLibrarySource({ sharedLibrary, tx = prisma }: PlanRead): LibrarySource {
  return sharedLibrary ? "shared" : tx;
}

/** A unit's closer names its chapter and teaches nothing. */
function toLearnPlan(saved: GoalPlanSource): GoalPlanSource {
  return { ...saved, items: saved.items.filter((item) => LEARN_KINDS.has(item.kind)) };
}

type ProjectedPlan = {
  allEntries: SkillEntry[];
  itemSkills: ItemSkillRows;
  members: MemberEntry[];
  plan: GoalPlanSource;
};

/** itemSkills may hold other plans' rows too: each plan takes only its own items' rows. */
function projectPlan({
  itemSkills,
  plan,
  withLeftOut,
}: {
  itemSkills: ItemSkillRows;
  plan: GoalPlanSource;
  withLeftOut: boolean;
}): ProjectedPlan {
  const itemEntries = expandItems({
    graph: parsePlanGraph(plan.graph),
    items: plan.items,
    skills: itemSkills,
  });

  const planned = itemEntries.length > 0 ? itemEntries : toGraphEntries(plan.graph);

  const leftOut = withLeftOut
    ? toLeftOutEntries({ graph: plan.graph, planned, settings: plan.settings })
    : [];

  return {
    allEntries: [...planned, ...leftOut],
    itemSkills,
    members: toMemberEntries({ items: plan.items, skills: itemSkills }),
    plan,
  };
}

function listProjectedSkillIds({ allEntries, members, plan }: ProjectedPlan): string[] {
  return [
    ...parsePlanGraph(plan.graph).skills.map((skill) => skill.skillId),
    ...allEntries.map((entry) => entry.skillId),
    ...members.flatMap((entry) => [entry.memberId, entry.skillId]),
  ];
}

function resolvePlan(
  { members, ...projected }: ProjectedPlan,
  survivorOf: (skillId: string) => string,
) {
  const allEntries = projected.allEntries.map((entry) => ({
    ...entry,
    skillId: survivorOf(entry.skillId),
  }));

  const survivingMembers = members.map((entry) => ({
    memberId: survivorOf(entry.memberId),
    skillId: survivorOf(entry.skillId),
  }));

  return {
    ...projected,
    allEntries,
    entries: firstPerSkill(allEntries),
    membersOf: Map.groupBy(survivingMembers, (entry) => entry.skillId),
    survivorOf,
  };
}

/** Returns null without a plan and resolves merged skills to their survivors. */
export async function loadPlanEntries(input: PlanRead) {
  const { goalId, source, withLeftOut, tx = prisma } = input;
  const saved = source ?? (await loadSavedGoalPlanSource(goalId, tx));

  if (!saved) {
    return null;
  }

  const from = getLibrarySource(input);
  const plan = toLearnPlan(saved);
  const itemSkills = await loadItemSkills(plan.items, from);
  const projected = projectPlan({ itemSkills, plan, withLeftOut });
  const survivorOf = await readSurvivorOf(unique(listProjectedSkillIds(projected)), from);

  return resolvePlan(projected, survivorOf);
}

/** Each plan skill's memberSkillIds: its finer lesson skills and the planned skills merged into it. */
export function listMemberSkillIds({
  entries,
  graph,
  membersOf,
  survivorOf,
}: {
  entries: readonly SkillEntry[];
  graph: PlanGraph;
  membersOf: ReadonlyMap<string, MemberEntry[]>;
  survivorOf: (skillId: string) => string;
}): Map<string, string[]> {
  // A planned skill merged since keeps the answers and mistakes recorded on it with its survivor.
  const merged = Map.groupBy(
    graph.skills.map(({ skillId }) => skillId).filter((skillId) => survivorOf(skillId) !== skillId),
    (skillId) => survivorOf(skillId),
  );

  return new Map(
    entries.map((entry) => [
      entry.skillId,
      unique([...toMemberSkillIds(entry.skillId, membersOf), ...(merged.get(entry.skillId) ?? [])]),
    ]),
  );
}

/**
 * Every skill these goals' plans hold, as their `GoalPlan` skills' memberSkillIds list them, read
 * for all goals at once so the reads don't grow with how many goals a learner has.
 */
export async function loadPlannedSkillIds(
  goalIds: readonly string[],
  { sharedLibrary = false }: { sharedLibrary?: boolean } = {},
): Promise<string[]> {
  const from: LibrarySource = sharedLibrary ? "shared" : prisma;

  const saved = await Promise.all(goalIds.map((goalId) => loadSavedGoalPlanSource(goalId)));
  const plans = saved.flatMap((source) => (source ? [toLearnPlan(source)] : []));

  if (plans.length === 0) {
    return [];
  }

  const itemSkills = await loadItemSkills(
    plans.flatMap((plan) => plan.items),
    from,
  );

  const projected = plans.map((plan) => projectPlan({ itemSkills, plan, withLeftOut: false }));

  const survivorOf = await readSurvivorOf(
    unique(projected.flatMap((plan) => listProjectedSkillIds(plan))),
    from,
  );

  return unique(
    projected.flatMap((plan) => {
      const { entries, membersOf } = resolvePlan(plan, survivorOf);
      const graph = parsePlanGraph(plan.plan.graph);

      return [...listMemberSkillIds({ entries, graph, membersOf, survivorOf }).values()].flat();
    }),
  );
}
