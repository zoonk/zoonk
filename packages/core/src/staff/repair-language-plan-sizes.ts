import "server-only";
import { STAFF_REPAIR_SCOPE } from "@zoonk/auth/cli-login-contract";
import { type CourseLevel, prisma, related } from "@zoonk/db";
import { isJsonObject } from "@zoonk/utils/json";
import { logInfo } from "@zoonk/utils/logger";
import { readLanguageAim } from "../language/aims/language-aims";
import { type PlanGraph, parsePlanGraph } from "../plans/path/plan-state";
import { refreshGoalPath } from "../plans/refresh-goal-path";
import { countLessons, restoreGraphSizes } from "./_utils/restore-graph-sizes";
import { getStaffActor } from "./get-staff-actor";

const PAGE_SIZE = 10;

export type LanguagePlanSizeRepair =
  | { status: "forbidden" | "missingScope" | "unauthorized" }
  | {
      status: "ready";
      checked: number;
      /** Each plan whose situations its sizing stretched past the skill graph, by its lessons. */
      stretched: { after: number; before: number; planId: string }[];
      /** Plans with an aim whose skill graph is gone, so their sizes can't be checked. */
      unverified: string[];
      repaired: number;
      /** With `apply`, plans already at their graph's sizes, or with no aim, laid out again. */
      relaid: number;
      /** The id to pass as `after` for the next page, or null after the last one. */
      next: string | null;
    };

type Sizes = ReadonlyMap<string, number>;

function toSizes(graph: unknown): Sizes {
  return new Map(parsePlanGraph(graph).skills.map((skill) => [skill.skillId, skill.lessons]));
}

/** Each language skill graph's lessons per situation, by the run that wrote it and its plans keep. */
async function loadGraphSizes(): Promise<ReadonlyMap<string, Sizes>> {
  const rows = await prisma.orm.public.LanguageSkillGraph.select("graph", "runId").all();
  return new Map(rows.map((row) => [row.runId, toSizes(row.graph)]));
}

/**
 * A goal with the same answers can replace a skill graph that lacks a band, and the graph a plan
 * was made from is then gone. Staff name the one that replaced it, so that plan sizes from it.
 */
async function loadNamedSizes(graphId: string | undefined): Promise<Sizes | undefined> {
  if (!graphId) {
    return undefined;
  }

  const row = await prisma.orm.public.LanguageSkillGraph.where({ id: graphId })
    .select("graph")
    .first();

  return row ? toSizes(row.graph) : undefined;
}

async function loadBands(graph: PlanGraph): Promise<Map<string, CourseLevel | null>> {
  const skills = await prisma.orm.public.Skill.where((row) =>
    row.id.in(graph.skills.map((skill) => skill.skillId)),
  )
    .select("id", "level")
    .all();

  return new Map(skills.map((skill) => [skill.id, skill.level]));
}

/**
 * A path laid out before a fix to what fills a situation can hold more lessons than its graph
 * gives it, so applying lays it out again; nothing changes when the path is current.
 */
async function relayPlan({
  apply,
  plan,
}: {
  apply: boolean;
  plan: { goalId: string; id: string };
}) {
  const refreshed = apply ? await refreshGoalPath({ goalId: plan.goalId }) : null;
  return refreshed?.status === "refreshed" ? ({ planId: plan.id, relaid: true } as const) : null;
}

async function repairPlan({
  apply,
  plan,
  sizes,
}: {
  apply: boolean;
  plan: { goalId: string; graph: unknown; id: string };
  sizes: Sizes | undefined;
}) {
  const graph = parsePlanGraph(plan.graph);

  if (!sizes || !graph.skills.some((skill) => sizes.has(skill.skillId))) {
    return { planId: plan.id, unverified: true } as const;
  }

  const bands = await loadBands(graph);
  const restored = restoreGraphSizes({ bands, graph, sizes });

  if (!restored) {
    return relayPlan({ apply, plan });
  }

  const report = { after: countLessons(restored), before: countLessons(graph), planId: plan.id };

  if (!apply) {
    return { ...report, repaired: false };
  }

  const { status } = await refreshGoalPath({
    goalId: plan.goalId,
    selectUpdate: async (context) => {
      const current = await loadBands(context.state.graph);

      const fresh = restoreGraphSizes({ bands: current, graph: context.state.graph, sizes });

      return fresh ? { state: { ...context.state, graph: fresh } } : null;
    },
  });

  return { ...report, repaired: status === "refreshed" };
}

/**
 * Puts the situations of language plans with an aim back at their skill graph's sizes, for a
 * release repair by a staff login: a page of plans at a time, after the `after` id, or the one
 * `plan` names. Their sizing used to stretch every situation to its band's hours; the path is then
 * laid out again under the current sizing, which drops the stand-ins the stretch added. A preview
 * only lists the plans it would change; applying needs the repair scope, and also lays out again
 * any other language path out of date. Running it twice finds nothing left.
 */
export async function repairLanguagePlanSizes({
  after,
  apply,
  plan: named,
}: {
  after?: string;
  apply: boolean;
  /** One plan, sized from the graph `graphId` names when the one it was made from is gone. */
  plan?: { graphId: string; id: string };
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

  const from = named ? undefined : after;

  const [plans, graphSizes, namedSizes] = await Promise.all([
    prisma.orm.public.Plan.where((row) => row.goal.some({ kind: "language", status: "active" }))
      .with((page) => named && page.where({ id: named.id }))
      .with((page) => from && page.where((row) => row.id.gt(from)))
      .orderBy((row) => row.id.asc())
      .limit(PAGE_SIZE)
      .select("goalId", "graph", "id", "runId")
      .include("goal", (goal) => goal.select("details"))
      .all(),
    loadGraphSizes(),
    loadNamedSizes(named?.graphId),
  ]);

  const results = [];

  for (const plan of plans) {
    // Only an aim stretched a plan's sizes, but any language path may predate the situation cap.
    const { details } = related(plan.goal);
    const aimed = readLanguageAim(isJsonObject(details) ? details : {});

    const sizes = graphSizes.get(plan.runId ?? "") ?? namedSizes;

    // oxlint-disable-next-line no-await-in-loop -- Each plan's path is laid out under its own lock, one at a time.
    const result = await (aimed ? repairPlan({ apply, plan, sizes }) : relayPlan({ apply, plan }));

    if (result) {
      results.push(result);
    }
  }

  const unverified = results.flatMap((result) => ("unverified" in result ? result.planId : []));
  const relaid = results.filter((result) => "relaid" in result).length;
  const sized = results.flatMap((result) => ("repaired" in result ? [result] : []));
  const repaired = sized.filter((result) => result.repaired).length;
  const next = plans.length === PAGE_SIZE ? (plans.at(-1)?.id ?? null) : null;
  const stretched = sized.map(({ repaired: _repaired, ...result }) => result);

  audit({
    checked: plans.length,
    ...(named && { graphId: named.graphId, planId: named.id }),
    relaid,
    repaired,
    status: "ready",
    stretched: stretched.length,
    unverified: unverified.length,
  });

  return { checked: plans.length, next, relaid, repaired, status: "ready", stretched, unverified };
}
