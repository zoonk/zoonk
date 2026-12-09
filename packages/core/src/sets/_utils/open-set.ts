import "server-only";
import { type Goal, type TransactionClient } from "@zoonk/db";
import { readBlockPayload } from "../../sessions/block-payload";
import { planNextSet } from "./planned-set";
import { type OpenSet, type SetFacts } from "./set-facts";
import { loadSetTitle } from "./set-title";

/**
 * A lesson of the set that's already under way, such as one started on a day the previous release
 * built, serves its stop, so the learner goes on with it instead of starting over.
 */
async function adoptActiveLessons(
  tx: TransactionClient,
  { goal, set }: { goal: Pick<Goal, "id">; set: OpenSet },
): Promise<OpenSet> {
  const lessonIds = set.stops.flatMap((stop) => stop.lessonId ?? []);

  const blocks =
    lessonIds.length > 0
      ? await tx.studySessionBlock.findMany({
          orderBy: { startedAt: "desc" },
          select: { id: true, lessonId: true, payload: true },
          where: { kind: "learn", session: { goalId: goal.id }, status: "active", stop: null },
        })
      : [];

  const adopted = set.stops.flatMap((stop) => {
    const block = blocks.find(
      (row) =>
        (stop.planItemId !== null && readBlockPayload(row).planItemId === stop.planItemId) ||
        (stop.lessonId !== null && row.lessonId === stop.lessonId),
    );

    return block ? [{ blockId: block.id, id: stop.id }] : [];
  });

  for (const { blockId, id } of adopted) {
    // One at a time: a transaction's connection runs one query at once.
    // oxlint-disable-next-line no-await-in-loop
    await tx.goalSetStop.update({ data: { blockId }, where: { id } });
  }

  return {
    ...set,
    stops: set.stops.map((stop) => ({
      ...stop,
      blockId: adopted.find((row) => row.id === stop.id)?.blockId ?? stop.blockId,
    })),
  };
}

/**
 * The goal's open set, opened now when it has none: the long task that's due, else its next
 * lessons and what closes them, else the challenges it has left. The caller holds the learner's
 * lock and passes facts read under it, so a goal never gets two open sets.
 */
export async function ensureOpenSet(
  tx: TransactionClient,
  { facts, goal, now }: { facts: SetFacts; goal: Goal; now: Date },
): Promise<OpenSet | "finished" | "preparing"> {
  if (facts.openSet) {
    return facts.openSet;
  }

  // The path of a plan still laid out on dates wasn't read here, so the next read works it out.
  if (facts.pathPending) {
    return "preparing";
  }

  const plan = planNextSet({
    items: facts.items,
    longTask: facts.longTask,
    phaseChallengesRequired: facts.phaseChallengesRequired,
    prerequisites: facts.prerequisites,
    sets: facts.sets,
  });

  if (plan.status !== "set") {
    return plan.status;
  }

  const { stops, ...set } = plan.set;

  const created = await tx.goalSet.create({
    data: {
      ...set,
      goalId: goal.id,
      openedAt: now,
      title: await loadSetTitle({ client: tx, facts, set: plan.set }),
    },
  });

  const saved = await tx.goalSetStop.createManyAndReturn({
    data: stops.map(({ title, ...stop }, position) => ({
      ...stop,
      position,
      setId: created.id,
      titleSnapshot: title,
    })),
  });

  return adoptActiveLessons(tx, {
    goal,
    set: { ...created, stops: saved.toSorted((a, b) => a.position - b.position) },
  });
}
