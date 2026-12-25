import "server-only";
import { chooseServiceTier } from "@zoonk/ai/provider-options";
import {
  type ConnectionSkill,
  writeGoalConnections,
} from "@zoonk/ai/tasks/curriculum/goal-connections";
import { db, eq, foundRow, sql, tables } from "@zoonk/db";
import { markPlansChanged } from "../learner/_utils/mark-learner-changed";
import { type CurriculumAnalytics } from "../library/curriculum/curriculum-scope";
import { revalidatePlanTags } from "./_utils/replan";
import { type PlanGraph, planGraphSchema } from "./path/plan-state";
import { toStoredGraph } from "./path/stored-graph";

const OWED_PLANS_PER_SWEEP = 200;

/**
 * A plan owes its sentences while it's unmarked and its goal asks one narrow question: an active
 * learn goal read as bounded, with a graph. Guests are included: they see Today and chapters too.
 */
const OWES_CONNECTIONS = sql`
  plan.connections_checked_at IS NULL
  AND goal.kind = 'learn'
  AND goal.status = 'active'
  AND goal.details ->> 'breadth' = 'bounded'
  AND jsonb_array_length(COALESCE(plan.graph -> 'skills', '[]'::jsonb)) > 0
`;

/** Internal bridge for the daily sweep: goals whose plan still owes its sentences. */
export async function listGoalsOwingConnections(): Promise<string[]> {
  const { rows: goals } = await db.execute<{ id: string }>(sql`
    SELECT goal.id
    FROM plans plan
    JOIN goals goal ON goal.id = plan.goal_id
    WHERE ${OWES_CONNECTIONS}
    ORDER BY plan.id DESC
    LIMIT ${OWED_PLANS_PER_SWEEP}
  `);

  return goals.map((goal) => goal.id);
}

/** What the writer reads: the plan's skills as the shared Library names them, with short keys. */
export type ConnectionRequest = {
  goalId: string;
  idsByKey: Record<string, string>;
  planId: string;
  /** Every skill of the graph the run read, so a skill added since still owes its sentence. */
  skillIds: string[];
  /** Empty when every shared skill already has its sentence, so no model is asked. */
  skills: ConnectionSkill[];
  userId: string;
};

function toConnectionSkills({
  edges,
  rows,
  skills,
}: {
  edges: readonly { prerequisiteId: string; skillId: string }[];
  rows: ReadonlyMap<string, { description: string; name: string }>;
  skills: readonly PlanGraph["skills"][number][];
}): { idsByKey: Record<string, string>; skills: ConnectionSkill[] } {
  // A private skill's words may be the learner's own, so it never reaches the writer.
  const shared = skills.filter((skill) => rows.has(skill.skillId));
  const keys = new Map(shared.map((skill, index) => [skill.skillId, `s${index + 1}`]));

  const neededBy = Map.groupBy(
    edges.filter((edge) => keys.has(edge.skillId)),
    (edge) => edge.prerequisiteId,
  );

  return {
    idsByKey: Object.fromEntries([...keys].map(([skillId, key]) => [key, skillId])),
    skills: shared.flatMap((skill) => {
      const row = rows.get(skill.skillId);
      const key = keys.get(skill.skillId);

      if (!row || !key) {
        return [];
      }

      return [
        {
          description: row.description,
          key,
          name: row.name,
          neededBy: (neededBy.get(skill.skillId) ?? []).flatMap(
            (edge) => keys.get(edge.skillId) ?? [],
          ),
          outcome: Boolean(skill.outcome),
        },
      ];
    }),
  };
}

/** Internal workflow bridge: the plan's skills to explain, or null when it no longer owes them. */
export async function loadConnectionRequest(goalId: string): Promise<ConnectionRequest | null> {
  const plan = await db.query.plans.findFirst({
    columns: { connectionsCheckedAt: true, graph: true, id: true },
    where: { goalId },
    with: { goal: { columns: { id: true, userId: true } } },
  });

  if (!plan || plan.connectionsCheckedAt) {
    return null;
  }

  const { skills } = planGraphSchema.parse(plan.graph);
  const skillIds = skills.map((skill) => skill.skillId);

  const [rows, edges] = await Promise.all([
    db.query.skills.findMany({
      columns: { description: true, id: true, name: true },
      where: { id: { in: [...skillIds] }, mergedIntoId: { isNull: true }, visibility: "public" },
    }),
    db.query.skillPrerequisites.findMany({
      columns: { prerequisiteId: true, skillId: true },
      where: { prerequisiteId: { in: [...skillIds] }, skillId: { in: [...skillIds] } },
    }),
  ]);

  const shared = new Map(rows.map((row) => [row.id, row]));
  const written = toConnectionSkills({ edges, rows: shared, skills });
  const owed = skills.some((skill) => !skill.goalConnection && shared.has(skill.skillId));

  return {
    goalId: plan.goal.id,
    planId: plan.id,
    skillIds,
    userId: plan.goal.userId,
    ...(owed ? written : { idsByKey: {}, skills: [] }),
  };
}

/** Internal workflow bridge for one step: each skill's sentence by its skill id. */
export async function writePlanConnections({
  analytics,
  goal,
  language,
  request,
}: {
  analytics: NonNullable<CurriculumAnalytics>;
  /** The goal's general form, never the learner's words. */
  goal: string;
  language: string;
  request: ConnectionRequest;
}): Promise<Record<string, string>> {
  if (request.skills.length === 0) {
    return {};
  }

  const { data } = await writeGoalConnections({
    analytics,
    goal,
    language,
    serviceTier: chooseServiceTier({ wait: "later" }),
    skills: request.skills,
  });

  return Object.fromEntries(
    Object.entries(data).flatMap(([key, text]): [string, string][] => {
      const skillId = request.idsByKey[key];
      return skillId && text ? [[skillId, text]] : [];
    }),
  );
}

/**
 * Internal workflow bridge: fills the sentences the plan's skills still lack and marks the plan
 * checked, an empty result included, so the sweep stops owing it. A sentence the plan already has
 * stays, and a skill added since the run read the graph leaves the plan owed. Planning reads the
 * graph without them, so the plan's lessons, version and undo stay as they are.
 */
export async function savePlanConnections({
  connections,
  request,
}: {
  connections: Readonly<Record<string, string>>;
  request: Pick<ConnectionRequest, "planId" | "skillIds" | "userId">;
}): Promise<boolean> {
  const saved = await db.transaction(async (tx) => {
    await markPlansChanged(tx, { planIds: [request.planId] });

    const plan = await tx.query.plans.findFirst({
      columns: { connectionsCheckedAt: true, graph: true },
      where: { id: request.planId },
    });

    if (!plan || plan.connectionsCheckedAt) {
      return false;
    }

    const graph = planGraphSchema.parse(plan.graph);
    const read = new Set(request.skillIds);

    const skills = graph.skills.map((skill) => {
      const goalConnection = skill.goalConnection ?? connections[skill.skillId];
      return goalConnection ? { ...skill, goalConnection } : skill;
    });

    const covered = skills.every((skill) => skill.goalConnection || read.has(skill.skillId));

    foundRow(
      await tx
        .update(tables.plans)
        .set({
          ...(covered && { connectionsCheckedAt: new Date() }),
          graph: toStoredGraph({ ...graph, skills }),
        })
        .where(eq(tables.plans.id, request.planId))
        .returning({ id: tables.plans.id }),
    );

    return true;
  });

  if (saved) {
    revalidatePlanTags(request.userId);
  }

  return saved;
}
