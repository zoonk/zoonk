import "server-only";
import { STAFF_REPAIR_SCOPE } from "@zoonk/auth/cli-login-contract";
import { type CourseLevel, prisma } from "@zoonk/db";
import { isJsonObject } from "@zoonk/utils/json";
import { logInfo } from "@zoonk/utils/logger";
import { readLanguageAim } from "../language/aims/language-aims";
import { type PlanGraph, parsePlanGraph } from "../plans/path/plan-state";
import { refreshGoalPath } from "../plans/refresh-goal-path";
import { type SourceGraph, countLessons, restoreGraphSizes } from "./_utils/restore-graph-sizes";
import { getStaffActor } from "./get-staff-actor";

const PAGE_SIZE = 10;

export type LanguagePlanSizeRepair =
  | { status: "forbidden" | "missingScope" | "unauthorized" }
  | {
      status: "ready";
      checked: number;
      /** Each plan whose situations its sizing stretched past the skill graph, by its lessons. */
      stretched: { after: number; before: number; planId: string }[];
      repaired: number;
      /** The id to pass as `after` for the next page, or null after the last one. */
      next: string | null;
    };

async function loadSourceGraphs(): Promise<SourceGraph[]> {
  const rows = await prisma.languageSkillGraph.findMany({ select: { graph: true, runId: true } });

  return rows.map((row) => ({
    runId: row.runId,
    sizes: new Map(
      parsePlanGraph(row.graph).skills.map((skill) => [skill.skillId, skill.lessons] as const),
    ),
  }));
}

async function loadBands(graph: PlanGraph): Promise<Map<string, CourseLevel | null>> {
  const skills = await prisma.skill.findMany({
    select: { id: true, level: true },
    where: { id: { in: graph.skills.map((skill) => skill.skillId) } },
  });

  return new Map(skills.map((skill) => [skill.id, skill.level]));
}

async function repairPlan({
  apply,
  plan,
  sources,
}: {
  apply: boolean;
  plan: {
    goal: { details: unknown };
    goalId: string;
    graph: unknown;
    id: string;
    runId: string | null;
  };
  sources: readonly SourceGraph[];
}) {
  if (!readLanguageAim(isJsonObject(plan.goal.details) ? plan.goal.details : {})) {
    return null;
  }

  const graph = parsePlanGraph(plan.graph);
  const bands = await loadBands(graph);
  const restored = restoreGraphSizes({ bands, graph, runId: plan.runId, sources });

  if (!restored) {
    return null;
  }

  const report = { after: countLessons(restored), before: countLessons(graph), planId: plan.id };

  if (!apply) {
    return { ...report, repaired: false };
  }

  const { status } = await refreshGoalPath({
    goalId: plan.goalId,
    selectUpdate: async (context) => {
      const current = await loadBands(context.state.graph);

      const fresh = restoreGraphSizes({
        bands: current,
        graph: context.state.graph,
        runId: plan.runId,
        sources,
      });

      return fresh ? { state: { ...context.state, graph: fresh } } : null;
    },
  });

  return { ...report, repaired: status === "refreshed" };
}

/**
 * Puts the situations of language plans with an aim back at their skill graph's sizes, for a
 * release repair by a staff login: a page of plans at a time, after the `after` id. Their sizing
 * used to stretch every situation to its band's hours; the path is then laid out again under the
 * current sizing, which drops the stand-ins the stretch added. A preview only lists the plans it
 * would change; applying needs the repair scope. Running it twice finds nothing left.
 */
export async function repairLanguagePlanSizes({
  after,
  apply,
}: {
  after?: string;
  apply: boolean;
}): Promise<LanguagePlanSizeRepair> {
  const actor = await getStaffActor(apply ? STAFF_REPAIR_SCOPE : undefined);
  const identified = "userId" in actor ? actor : null;

  const audit = (fields: object) =>
    logInfo(
      JSON.stringify({
        actorUserId: identified?.userId ?? null,
        apply,
        clientId: identified?.clientId ?? null,
        event: "staff.language-plan-size-repair",
        ...fields,
      }),
    );

  if (actor.status !== "ready") {
    audit({ status: actor.status });
    return { status: actor.status };
  }

  const [plans, sources] = await Promise.all([
    prisma.plan.findMany({
      orderBy: { id: "asc" },
      select: {
        goal: { select: { details: true } },
        goalId: true,
        graph: true,
        id: true,
        runId: true,
      },
      take: PAGE_SIZE,
      where: {
        goal: { kind: "language", status: "active" },
        id: after ? { gt: after } : undefined,
      },
    }),
    loadSourceGraphs(),
  ]);

  const results = [];

  for (const plan of plans) {
    // oxlint-disable-next-line no-await-in-loop -- Each plan's path is laid out under its own lock, one at a time.
    const result = await repairPlan({ apply, plan, sources });

    if (result) {
      results.push(result);
    }
  }

  const repaired = results.filter((result) => result.repaired).length;
  const next = plans.length === PAGE_SIZE ? (plans.at(-1)?.id ?? null) : null;
  const stretched = results.map(({ repaired: _repaired, ...result }) => result);

  audit({ checked: plans.length, repaired, status: "ready", stretched: stretched.length });

  return { checked: plans.length, next, repaired, status: "ready", stretched };
}
