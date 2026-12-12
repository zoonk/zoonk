import "server-only";
import { type Goal, type TransactionClient } from "@zoonk/db";
import { type FollowUp } from "../../follow-ups/follow-up-contract";
import { oweFollowUps } from "../../follow-ups/owe-follow-ups";
import { markLessonsAsked } from "../../lookahead/_utils/lessons-asked";
import { readBlockPayload } from "../../sessions/block-payload";
import { planNextSet } from "./planned-set";
import { loadReturningLesson } from "./returning-lesson";
import { type OpenSet, type SetFacts, loadSetFacts } from "./set-facts";
import { getGoalSetId } from "./set-id";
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
    // oxlint-disable-next-line no-await-in-loop -- Each stop gets its own block, in turn on the transaction's one connection.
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

  const { stops: planned, ...set } = plan.set;

  const returning =
    set.kind === "lessons" && planned.some((stop) => stop.kind === "lesson")
      ? await loadReturningLesson(tx, { facts, now, userId: goal.userId })
      : null;

  const stops = returning?.stop ? [returning.stop, ...planned] : planned;

  if (returning && returning.followUps.length > 0) {
    await oweFollowUps({ db: tx, followUps: returning.followUps, userId: goal.userId });
  }

  const created = await tx.goalSet.create({
    data: {
      ...set,
      goalId: goal.id,
      id: getGoalSetId({ goalId: goal.id, kind: set.kind, number: set.number }),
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

export async function openAndPrepareNextSet(
  tx: TransactionClient,
  {
    also = [],
    facts,
    goal,
    now,
  }: { also?: readonly FollowUp[]; facts: SetFacts; goal: Goal; now: Date },
): Promise<void> {
  const next = await ensureOpenSet(tx, { facts, goal, now });

  const lessonsAskedAt =
    next === "preparing" ? await markLessonsAsked(tx, { goalId: goal.id, now }) : null;

  await oweFollowUps({
    db: tx,
    followUps: [
      { input: { goalId: goal.id, lessonsAskedAt }, kind: "prepareGoalLessons" },
      ...(facts.oldLayout ? [{ input: { goalId: goal.id }, kind: "refreshPath" as const }] : []),
      ...also,
    ],
    userId: goal.userId,
  });
}

/** A test or its Undo can change what comes first before the learner has acted on any stop. */
export async function replacePreparedSet(
  tx: TransactionClient,
  { goalId, now, restoredKey }: { goalId: string; now: Date; restoredKey?: string },
): Promise<boolean> {
  const { count } = await tx.goalSet.deleteMany({
    where: {
      finishedAt: null,
      goalId,
      kind: "lessons",
      stops: {
        every: { blockId: null, status: { in: ["todo", "known"] } },
        ...(restoredKey && { none: { key: restoredKey } }),
      },
    },
  });

  if (count === 0) {
    return false;
  }

  const goal = await tx.goal.findUniqueOrThrow({ where: { id: goalId } });
  const facts = goal.status === "active" && (await loadSetFacts({ client: tx, goal, now }));

  if (!facts) {
    return true;
  }

  if (restoredKey) {
    // Undo already owes the plan's lessons.
    await ensureOpenSet(tx, { facts, goal, now });
  } else {
    await openAndPrepareNextSet(tx, { facts, goal, now });
  }

  return true;
}
