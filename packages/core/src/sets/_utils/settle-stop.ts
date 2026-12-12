import "server-only";
import { type Goal, type GoalSetStop, type TransactionClient } from "@zoonk/db";
import { oweFollowUps } from "../../follow-ups/owe-follow-ups";
import { getActivityDay } from "../../learner/_utils/activity-day";
import { markLessonsAsked } from "../../lookahead/_utils/lessons-asked";
import { toIsoDate } from "../../plans/path/plan-date";
import { ensureOpenSet, replacePreparedSet } from "./open-set";
import { readReturningKey } from "./returning-lesson";
import { type OpenSet, type SetFacts, loadSetFacts } from "./set-facts";

type StopStatus = GoalSetStop["status"];

type StopChange = Pick<GoalSetStop, "brainPower" | "finishedAt" | "id" | "status">;

type StopBlock = { brainPower: number; completedAt: Date | null; id: string; status: string };

/** What a stop's block and its plan item say it is now; its saved status when neither says more. */
function readStopStatus({
  block,
  itemStatus,
  stop,
}: {
  block: StopBlock | undefined;
  itemStatus: string | undefined;
  stop: GoalSetStop;
}): StopStatus {
  if (stop.status === "done" || stop.status === "skipped") {
    return stop.status;
  }

  if (block?.status === "completed") {
    return "done";
  }

  if (block?.status === "skipped") {
    return "skipped";
  }

  if (itemStatus === "done") {
    return "done";
  }

  if (stop.kind === "lesson" && itemStatus === "testedOut") {
    return block?.status === "active" ? "todo" : "known";
  }

  return "todo";
}

async function loadStopChanges(
  tx: TransactionClient,
  { now, set }: { now: Date; set: OpenSet },
): Promise<StopChange[]> {
  const blockIds = set.stops.flatMap((stop) => stop.blockId ?? []);
  const itemIds = set.stops.flatMap((stop) => stop.planItemId ?? []);
  // A lesson that came back has its item done already, so only its block says when it's done again.
  const lessonIds = set.stops.flatMap((stop) =>
    stop.planItemId || readReturningKey(stop.key) ? [] : (stop.lessonId ?? []),
  );

  const blocks: StopBlock[] =
    blockIds.length > 0
      ? await tx.studySessionBlock.findMany({
          select: { brainPower: true, completedAt: true, id: true, status: true },
          where: { id: { in: blockIds } },
        })
      : [];

  // A lesson that joined the set before its plan item was saved is found by the lesson itself.
  const items =
    itemIds.length + lessonIds.length > 0
      ? await tx.planItem.findMany({
          select: { id: true, lessonId: true, status: true },
          where: {
            OR: [{ id: { in: itemIds } }, { lessonId: { in: lessonIds } }],
            plan: { goalId: set.goalId },
          },
        })
      : [];

  return set.stops.flatMap((stop) => {
    const block = blocks.find((row) => row.id === stop.blockId);

    const itemStatus = items.find((row) =>
      stop.planItemId
        ? row.id === stop.planItemId
        : lessonIds.includes(stop.lessonId ?? "") && row.lessonId === stop.lessonId,
    )?.status;

    const status = readStopStatus({ block, itemStatus, stop });

    if (status === stop.status) {
      return [];
    }

    return [
      {
        brainPower: status === "done" ? (block?.brainPower ?? 0) : 0,
        finishedAt: status === "todo" ? null : (block?.completedAt ?? now),
        id: stop.id,
        status,
      },
    ];
  });
}

/** The path as the finished set leaves it: a lesson it served is studied, whatever its item says yet. */
function withSetStudied({ facts, set }: { facts: SetFacts; set: OpenSet }): SetFacts {
  const studied = new Set(
    set.stops.flatMap((stop) =>
      stop.kind === "lesson" && (stop.status === "done" || stop.status === "known")
        ? [stop.key]
        : [],
    ),
  );

  return {
    ...facts,
    items: facts.items.map((item) =>
      studied.has(item.key) && item.status === "todo" ? { ...item, status: "done" } : item,
    ),
    openSet: null,
    sets: facts.sets.map((past) =>
      past.id === set.id
        ? {
            ...past,
            ...set,
            studied: set.stops.some((stop) => stop.kind === "lesson" && stop.status === "done"),
          }
        : past,
    ),
  };
}

/**
 * A set with no stop left is finished and the goal's next one opens with it, so a learner never
 * waits between sets. It owes what the next sets need written, the path of a plan the previous
 * release laid out on dates, and the memory check a finished set of lessons calls for.
 */
async function finishSet(
  tx: TransactionClient,
  { facts, goal, now, set }: { facts: SetFacts; goal: Goal; now: Date; set: OpenSet },
): Promise<void> {
  await tx.goalSet.update({ data: { finishedAt: now }, where: { id: set.id } });

  const finished = { ...set, finishedAt: now };

  const next = await ensureOpenSet(tx, {
    facts: withSetStudied({ facts, set: finished }),
    goal,
    now,
  });

  const followUps = [
    ...(facts.oldLayout ? [{ input: { goalId: goal.id }, kind: "refreshPath" as const }] : []),
    ...(set.kind === "lessons"
      ? [
          {
            input: {
              date: toIsoDate(getActivityDay({ finishedAt: now, goal })),
              endedAt: now.toISOString(),
              goalId: goal.id,
              setId: set.id,
              timeZone: facts.timeZone,
            },
            kind: "checkDailyInsight" as const,
          },
        ]
      : []),
  ];

  // A goal whose next lessons aren't outlined reads as getting them from now on.
  const lessonsAskedAt =
    next === "preparing" ? await markLessonsAsked(tx, { goalId: goal.id, now }) : null;

  await oweFollowUps({
    db: tx,
    followUps: [
      { input: { goalId: goal.id, lessonsAskedAt }, kind: "prepareGoalLessons" },
      ...followUps,
    ],
    userId: goal.userId,
  });
}

/**
 * Brings a goal's open set in line with what its stops' blocks and plan items say now: a finished
 * block's stop is done, a skipped one's is skipped, a lesson a test found known is known, and one
 * an undo brought back is to do again. When no stop is left, the set is finished and the next one
 * opens. Call it in the transaction that changed a block or a plan item, under the learner's lock.
 * Calling it again changes nothing.
 */
export async function settleOpenSet(
  tx: TransactionClient,
  { goalId, now }: { goalId: string; now: Date },
): Promise<void> {
  const open = await tx.goalSet.findFirst({
    include: { stops: { orderBy: { position: "asc" } } },
    where: { finishedAt: null, goalId },
  });

  if (!open) {
    return;
  }

  const changes = await loadStopChanges(tx, { now, set: open });

  for (const { id, ...data } of changes) {
    // oxlint-disable-next-line no-await-in-loop -- Each stop gets its own status and time, in turn on the transaction's one connection.
    await tx.goalSetStop.update({ data, where: { id } });
  }

  const stops = open.stops.map((stop) => ({
    ...stop,
    ...changes.find((change) => change.id === stop.id),
  }));

  const lessons = stops.filter((stop) => stop.kind === "lesson" && !readReturningKey(stop.key));

  if (
    lessons.length > 0 &&
    lessons.every((stop) => stop.status === "known") &&
    (await replacePreparedSet(tx, { goalId, now }))
  ) {
    return;
  }

  if (stops.some((stop) => stop.status === "todo")) {
    return;
  }

  const goal = await tx.goal.findUnique({ where: { id: goalId } });
  const facts = goal && (await loadSetFacts({ client: tx, goal, now }));

  if (goal && facts) {
    await finishSet(tx, { facts, goal, now, set: { ...open, stops } });
  }
}

/**
 * Call in the transaction that finished or skipped blocks: a finished one keeps the learner-local
 * day it was finished on, and the open set of each goal a block serves a stop of is settled.
 */
export async function settleBlockSets(
  tx: TransactionClient,
  { blockIds, timeZone }: { blockIds: readonly string[]; timeZone?: string },
): Promise<void> {
  if (blockIds.length === 0) {
    return;
  }

  const blocks = await tx.studySessionBlock.findMany({
    select: {
      completedAt: true,
      id: true,
      session: { select: { goal: { select: { timezone: true } } } },
      status: true,
    },
    where: { id: { in: [...blockIds] } },
  });

  for (const { completedAt, id, session, status } of blocks) {
    if (status === "completed" && completedAt) {
      const finishedOn = getActivityDay({ finishedAt: completedAt, goal: session.goal, timeZone });
      // oxlint-disable-next-line no-await-in-loop -- Each block gets its own day, in turn on the transaction's one connection.
      await tx.studySessionBlock.update({ data: { finishedOn }, where: { id } });
    }
  }

  const now = new Date();

  const stops = await tx.goalSetStop.findMany({
    select: { set: { select: { goalId: true } } },
    where: { blockId: { in: [...blockIds] }, set: { finishedAt: null } },
  });

  const goalIds = [...new Set(stops.map((stop) => stop.set.goalId))];

  for (const goalId of goalIds) {
    // oxlint-disable-next-line no-await-in-loop -- Each goal's set settles in turn on the transaction's one connection.
    await settleOpenSet(tx, { goalId, now });
  }
}

/**
 * Call in the transaction that changed the plan items of lessons: one studied outside its stop, one
 * a test found known, or one an undo brought back. Each goal's open set that holds one is settled.
 */
export async function settleLessonSets(
  tx: TransactionClient,
  { lessonIds, userId }: { lessonIds: readonly string[]; userId: string },
): Promise<void> {
  if (lessonIds.length === 0) {
    return;
  }

  const stops = await tx.goalSetStop.findMany({
    select: { set: { select: { goalId: true } } },
    where: {
      kind: "lesson",
      lessonId: { in: [...lessonIds] },
      set: { finishedAt: null, goal: { userId } },
      status: { in: ["known", "todo"] },
    },
  });

  const now = new Date();

  for (const goalId of new Set(stops.map((stop) => stop.set.goalId))) {
    // oxlint-disable-next-line no-await-in-loop -- Each goal's set settles in turn on the transaction's one connection.
    await settleOpenSet(tx, { goalId, now });
  }
}
