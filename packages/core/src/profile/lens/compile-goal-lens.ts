import "server-only";
import { compileLens } from "@zoonk/ai/tasks/profile/compile-lens";
import { prisma } from "@zoonk/db";
import { type OwedFollowUp } from "../../follow-ups/follow-up-contract";
import { claimAskUsage, isAskCurrent, settleAsk } from "../_utils/profile-follow-up";
import { MAX_SAYINGS_IN_PROMPT } from "../sayings/saying-contract";
import { LENS_CATALOG_VERSION, type LensEntry } from "./lens-contract";
import { decideOrderFromSayings } from "./lesson-order-rules";
import { sayingsReaching } from "./load-goal-lens";

type LensTask = Extract<OwedFollowUp, { kind: "compileGoalLens" }>;

async function readLatestSayings({ goalId, userId }: { goalId: string; userId: string }) {
  const latest = await prisma.learnerSaying.findMany({
    orderBy: [{ updatedAt: "desc" }, { id: "desc" }],
    select: { id: true, text: true },
    take: MAX_SAYINGS_IN_PROMPT,
    where: sayingsReaching({ goalId, userId }),
  });

  return latest.toReversed();
}

/**
 * The one model call of a lens compile, for a workflow step; null when the ask was replaced, the
 * goal is gone or usage refused it.
 */
export async function writeGoalLens(task: LensTask): Promise<{ entries: LensEntry[] } | null> {
  const {
    input: { goalId },
    userId,
  } = task;

  const [current, goal, sayings] = await Promise.all([
    isAskCurrent(task),
    prisma.goal.findFirst({
      select: { language: true, title: true },
      where: { id: goalId, userId },
    }),
    readLatestSayings({ goalId, userId }),
  ]);

  if (!current || !goal) {
    return null;
  }

  if (sayings.length === 0) {
    return { entries: [] };
  }

  if (!(await claimAskUsage(task))) {
    return null;
  }

  const { data } = await compileLens({
    analytics: { contentScope: "personal", distinctId: userId, goalId },
    goal: goal.title,
    language: goal.language,
    sayings,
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

  if (result.status === "failed") {
    await settleAsk(task, null);
    return;
  }

  const { lens } = result;

  await settleAsk(task, async (tx) => {
    const goal = await tx.goal.findFirst({ select: { id: true }, where: { id: goalId, userId } });

    if (!lens || !goal) {
      return false;
    }

    const [row, sayings] = await Promise.all([
      tx.goalLens.findUnique({ where: { goalId } }),
      tx.learnerSaying.findMany({
        select: { id: true, updatedAt: true },
        where: {
          ...sayingsReaching({ goalId, userId }),
          id: { in: lens.entries.map((entry) => entry.sayingId) },
        },
      }),
    ]);

    const live = new Map(sayings.map((saying) => [saying.id, saying]));
    const entries = lens.entries.filter((entry) => live.has(entry.sayingId));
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
}
