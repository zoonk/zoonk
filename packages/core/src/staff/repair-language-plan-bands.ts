import "server-only";
import { type CourseLevel, prisma } from "@zoonk/db";
import { loadMissingGraphBands } from "../language/aims/stored-graph-bands";
import { parsePlanGraph } from "../plans/path/plan-state";
import { getRepairActor } from "./_utils/repair-actor";

const PAGE_SIZE = 25;

export type LanguagePlanBandsRepair =
  | { status: "forbidden" | "missingScope" | "unauthorized" }
  | {
      status: "ready";
      checked: number;
      /** Each plan whose graph has no situations in a band an aim reaches, with those bands. */
      short: { goalId: string; missing: CourseLevel[]; planId: string }[];
      /** The id to pass as `after` for the next page, or null after the last one. */
      next: string | null;
    };

/**
 * Lists the language plans made before every graph had to reach the highest aim, a page at a time
 * after the `after` id, or the one plan of `goalId`. Applying needs the repair scope; the API then writes each one's missing
 * bands, which costs one skill graph call per plan unless a goal with the same answers has a whole
 * graph to share. Running it again after those runs finish finds nothing left.
 */
export async function repairLanguagePlanBands({
  after,
  apply,
  goalId,
}: {
  after?: string;
  apply: boolean;
  goalId?: string;
}): Promise<LanguagePlanBandsRepair> {
  const { actor, audit } = await getRepairActor({
    apply,
    event: "staff.language-plan-bands-repair",
    target: { after: after ?? null, goalId: goalId ?? null },
  });

  if (actor.status !== "ready") {
    audit({ status: actor.status });
    return { status: actor.status };
  }

  const plans = await prisma.plan.findMany({
    orderBy: { id: "asc" },
    select: { goalId: true, graph: true, id: true },
    take: PAGE_SIZE,
    where: { goal: { kind: "language" }, goalId, id: after ? { gt: after } : undefined },
  });

  const listed = await Promise.all(
    plans.map(async (plan) => {
      const built = parsePlanGraph(plan.graph).skills.length > 0;
      const missing = built ? await loadMissingGraphBands({ graph: plan.graph }) : [];
      return { goalId: plan.goalId, missing, planId: plan.id };
    }),
  );

  const short = listed.filter((plan) => plan.missing.length > 0);
  const next = plans.length === PAGE_SIZE ? (plans.at(-1)?.id ?? null) : null;

  audit({ apply, checked: plans.length, short: short.length, status: "ready" });

  return { checked: plans.length, next, short, status: "ready" };
}
