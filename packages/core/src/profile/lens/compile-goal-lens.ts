import "server-only";
import { compileLens } from "@zoonk/ai/tasks/profile/compile-lens";
import { prisma } from "@zoonk/db";
import { revalidateCacheTags } from "../../cache/revalidate-cache-tags";
import { getLearningProfileCacheTag } from "../../cache/tags";
import { toUsageClaimTarget } from "../../entitlements/_utils/usage-claim-target";
import { claimUsageFor } from "../../entitlements/claim-usage";
import { type OwedFollowUp } from "../../follow-ups/follow-up-contract";
import { unchanged, writeLearnerChange } from "../../learner/_utils/write-learner-change";
import { LENS_CATALOG_VERSION, type LensEntry } from "./lens-contract";
import { decideOrderFromSayings } from "./lesson-order-rules";
import { sayingsReaching } from "./load-goal-lens";

type LensTask = Extract<OwedFollowUp, { kind: "compileGoalLens" }>;

function currentAsk({ id, revision, userId }: LensTask) {
  return { failedAt: null, id, kind: "compileGoalLens" as const, revision, userId };
}

function readSayings({ goalId, userId }: { goalId: string; userId: string }) {
  return prisma.learnerSaying.findMany({
    orderBy: [{ updatedAt: "asc" }, { id: "asc" }],
    select: { id: true, text: true, updatedAt: true },
    where: sayingsReaching({ goalId, userId }),
  });
}

/**
 * The one model call of a lens compile, for a workflow step; null when the ask was replaced, the
 * goal is gone or usage refused it. Without sayings there's nothing to ask a model.
 */
export async function writeGoalLens(task: LensTask): Promise<{ entries: LensEntry[] } | null> {
  const {
    id,
    input: { goalId },
    revision,
    userId,
  } = task;

  const [ask, goal, sayings] = await Promise.all([
    prisma.followUp.findUnique({ where: currentAsk(task) }),
    prisma.goal.findFirst({
      select: { language: true, title: true },
      where: { id: goalId, userId },
    }),
    readSayings({ goalId, userId }),
  ]);

  if (!ask || !goal) {
    return null;
  }

  if (sayings.length === 0) {
    return { entries: [] };
  }

  const targetId = toUsageClaimTarget(`goal-lens:${id}:${revision}`);
  const claim = await claimUsageFor({ kind: "assist", targetId, userId });

  if (claim.status !== "allowed") {
    return null;
  }

  const { data } = await compileLens({
    analytics: { contentScope: "personal", distinctId: userId, goalId },
    goal: goal.title,
    language: goal.language,
    sayings: sayings.map((saying) => ({ id: saying.id, text: saying.text })),
  });

  return { entries: data.entries };
}

/** Saves a compile unless a newer ask replaced it; entries of sayings removed meanwhile drop out. */
export async function finishGoalLens({
  result,
  task,
}: {
  result: { status: "failed" } | { status: "compiled"; lens: { entries: LensEntry[] } | null };
  task: LensTask;
}): Promise<void> {
  const {
    input: { goalId },
    userId,
  } = task;

  const where = currentAsk(task);

  if (result.status === "failed") {
    await prisma.followUp.updateMany({ data: { failedAt: new Date() }, where });
    return;
  }

  const changed = await writeLearnerChange({ userId }, async (tx) => {
    const { count } = await tx.followUp.deleteMany({ where });

    if (count === 0) {
      return unchanged(false);
    }

    const goal = await tx.goal.findFirst({ select: { id: true }, where: { id: goalId, userId } });

    if (!result.lens || !goal) {
      return false;
    }

    const [row, sayings] = await Promise.all([
      tx.goalLens.findUnique({ where: { goalId } }),
      tx.learnerSaying.findMany({
        select: { id: true, updatedAt: true },
        where: sayingsReaching({ goalId, userId }),
      }),
    ]);

    const live = new Map(sayings.map((saying) => [saying.id, saying]));
    const entries = result.lens.entries.filter((entry) => live.has(entry.sayingId));
    const order = entries.find((entry) => entry.facet === "order");
    const saying = order ? live.get(order.sayingId) : undefined;
    const now = new Date();

    const orderChange = decideOrderFromSayings({
      now,
      orderEntry: order && saying ? { saying, value: order.value } : null,
      row,
    });

    const data = { catalogVersion: LENS_CATALOG_VERSION, compiledAt: now, entries, ...orderChange };

    await tx.goalLens.upsert({
      create: { ...data, goalId, userId },
      update: data,
      where: { goalId },
    });

    return true;
  });

  if (changed) {
    revalidateCacheTags([getLearningProfileCacheTag(userId)]);
  }
}
