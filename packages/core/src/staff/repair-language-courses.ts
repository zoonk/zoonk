import "server-only";
import { db } from "@zoonk/db";
import {
  type OldLanguageBand,
  listOldLanguageBands,
  listPlansBehindCourse,
} from "../library/curriculum/language-bands/old-bands";
import { listStudiedGoals } from "../library/curriculum/language-bands/relay-plan";
import { getRepairActor } from "./_utils/repair-actor";

/**
 * What a band outlined again spends: its outline, matching its old chapters, tagging its skills.
 */
const BAND_TASKS = ["course-outline", "teaching-chapters", "skill-levels"] as const;

const PRICED_CALLS = 100;

export type LanguageCourseRepair =
  | { status: "forbidden" | "missingScope" | "unauthorized" }
  | {
      bands: Omit<OldLanguageBand, "forExam">[];
      /** What outlining them again costs, from what these calls cost lately; null when none ran. */
      costUsd: number | null;
      /** Old bands left alone, since an exam's learners study their course too. */
      heldForExams: Omit<OldLanguageBand, "forExam">[];
      /** Plans whose next lessons are still in chapters an earlier run replaced. */
      plansBehind: number;
      /**
       * Goals studied in the last month, whose next two lessons are written on top of `costUsd`.
       */
      plansStudied: number;
      status: "nothingLeft" | "preview" | "start";
    };

async function getBandCost(): Promise<number | null> {
  const costs = await Promise.all(
    BAND_TASKS.map(async (task) => {
      const calls = await db.query.aiCalls.findMany({
        columns: { costUsd: true },
        limit: PRICED_CALLS,
        orderBy: { createdAt: "desc" },
        where: { costUsd: { gt: 0 }, task },
      });

      return calls.reduce((sum, call) => sum + (call.costUsd ?? 0), 0) / Math.max(1, calls.length);
    }),
  );

  const [outline = 0] = costs;
  return outline > 0 ? costs.reduce((sum, cost) => sum + cost, 0) : null;
}

/**
 * Finds the bands of shared language courses an older outline wrote, for a release repair by a
 * staff login. A preview lists them and starts nothing; `start` tells the API to outline them
 * again, which needs the repair scope. A band done once isn't listed again, so a repair that
 * stopped goes on where it was.
 */
export async function repairLanguageCourses({
  apply,
}: {
  apply: boolean;
}): Promise<LanguageCourseRepair> {
  const { actor, audit } = await getRepairActor({
    apply,
    event: "staff.language-course-repair",
    target: { apply },
  });

  if (actor.status !== "ready") {
    audit({ status: actor.status });
    return { status: actor.status };
  }

  const [found, behind, bandCost] = await Promise.all([
    listOldLanguageBands(),
    listPlansBehindCourse(),
    getBandCost(),
  ]);

  const pick = (forExam: boolean) =>
    found.flatMap(({ forExam: held, ...band }) => (held === forExam ? [band] : []));

  const bands = pick(false);
  const asked = apply ? "start" : "preview";
  const status = bands.length + behind.length > 0 ? asked : "nothingLeft";

  const studied = await listStudiedGoals({ courseIds: bands.map((band) => band.courseId) });

  audit({ bands: bands.length, plansBehind: behind.length, status });

  return {
    bands,
    costUsd: bandCost === null ? null : Number((bandCost * bands.length).toFixed(2)),
    heldForExams: pick(true),
    plansBehind: behind.length,
    plansStudied: studied.length,
    status,
  };
}
