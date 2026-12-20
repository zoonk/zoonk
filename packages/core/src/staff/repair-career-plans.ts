import "server-only";
import { prisma } from "@zoonk/db";
import { revalidateCacheTags } from "../cache/revalidate-cache-tags";
import { getGoalsCacheTag, getLearnerModelCacheTag } from "../cache/tags";
import { oweGoalCurriculumRebuild } from "../goals/goal-rebuild-follow-up";
import { unchanged, writeLearnerChange } from "../learner/_utils/write-learner-change";
import { getRepairActor } from "./_utils/repair-actor";

const PAGE_SIZE = 25;

const RESEARCHED_SYLLABI = {
  origin: "research" as const,
  source: { structure: { equals: "syllabus", path: ["topic"] } },
};

export type CareerPlansRepair =
  | { status: "forbidden" | "missingScope" | "unauthorized" }
  | {
      status: "ready";
      goals: { goalId: string; references: number; revealed: boolean }[];
      rebuilt: number;
      /** The id to pass as `after` for the next page, or null after the last one. */
      next: string | null;
    };

/**
 * Lists the career change goals whose research found university syllabi, from before a career
 * change stopped researching them: the coverage check added a field's academic topics to the path,
 * some ahead of the role's own work. Applying needs the repair scope; it drops each goal's
 * researched references and writes its plan again, free for its learner, keeping the courses it
 * teaches in. A page at a time after the `after` id; running it again finds nothing left.
 */
export async function repairCareerPlans({
  after,
  apply,
}: {
  after?: string;
  apply: boolean;
}): Promise<CareerPlansRepair> {
  const { actor, audit } = await getRepairActor({
    apply,
    event: "staff.career-plans-repair",
    target: { after: after ?? null },
  });

  if (actor.status !== "ready") {
    audit({ status: actor.status });
    return { status: actor.status };
  }

  const found = await prisma.goal.findMany({
    orderBy: { id: "asc" },
    select: {
      _count: { select: { goalSources: { where: RESEARCHED_SYLLABI } } },
      id: true,
      planRevealedAt: true,
      userId: true,
    },
    take: PAGE_SIZE,
    where: {
      details: { equals: "careerChange", path: ["purpose"] },
      goalSources: { some: RESEARCHED_SYLLABI },
      id: after ? { gt: after } : undefined,
      kind: "learn",
    },
  });

  const goals = found.map((goal) => ({
    goalId: goal.id,
    references: goal._count.goalSources,
    revealed: goal.planRevealedAt !== null,
  }));

  const next = found.length === PAGE_SIZE ? (found.at(-1)?.id ?? null) : null;

  if (!apply) {
    audit({ apply, goals: goals.length, status: "ready" });
    return { goals, next, rebuilt: 0, status: "ready" };
  }

  // A repair that ran at the same time already dropped the goal's syllabi and owed its rebuild.
  const rebuilt = await Promise.all(
    found.map((goal) =>
      writeLearnerChange<boolean>({ userId: goal.userId }, async (tx) => {
        const { count } = await tx.goalSource.deleteMany({
          where: { goalId: goal.id, ...RESEARCHED_SYLLABI },
        });

        if (count === 0) {
          return unchanged(false);
        }

        await oweGoalCurriculumRebuild({ db: tx, goal, repair: true });
        return true;
      }),
    ),
  );

  revalidateCacheTags(
    found.flatMap((goal) => [getGoalsCacheTag(goal.userId), getLearnerModelCacheTag(goal.userId)]),
  );

  const count = rebuilt.filter(Boolean).length;
  audit({ apply, goals: goals.length, rebuilt: count, status: "ready" });
  return { goals, next, rebuilt: count, status: "ready" };
}
