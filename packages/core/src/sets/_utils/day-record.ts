import "server-only";
import { type Goal, type TransactionClient, prisma } from "@zoonk/db";
import { getBlockFinishDay } from "../../learner/_utils/activity-day";
import { hasSavedPath } from "../../plans/path/compute-path";
import { type StudySessionRow } from "../../sessions/_utils/study-session-access";
import { type MissionDocument } from "../../sessions/missions/catalog";
import { loadMissionDocument } from "../../sessions/missions/goal-missions";
import { buildGoalNext, loadGoalNext } from "./load-goal-next";
import { type SetFacts } from "./set-facts";
import { type StopBlockData } from "./stop-blocks";

/**
 * The day's missions for a goal whose record of that day isn't made yet, picked before the write
 * that makes it, since they're read on connections a transaction can't wait for. Null once the
 * record exists: its missions were saved with it.
 */
export async function loadNewDayMissions({
  facts,
  goal,
  now,
}: {
  facts: SetFacts;
  goal: Goal;
  now: Date;
}): Promise<MissionDocument | null> {
  const saved = await prisma.studySession.findUnique({
    select: { id: true },
    where: { userGoalDate: { goalId: goal.id, localDate: facts.today, userId: goal.userId } },
  });

  if (saved) {
    return null;
  }

  const next = await buildGoalNext({ client: prisma, facts, goal, now });
  return loadMissionDocument({ goal, items: facts.items, next, now });
}

/**
 * The record of what a goal's learner did on a local day, made by the first write that needs it
 * with the day's missions. Blocks the previous release laid out for the day and nobody started are
 * passed over, so the day holds only what the learner chose to start.
 */
export async function ensureDayRecord(
  tx: TransactionClient,
  { goal, missions, today }: { goal: Goal; missions: MissionDocument | null; today: Date },
): Promise<StudySessionRow> {
  const key = { goalId: goal.id, localDate: today, userId: goal.userId };

  const record = await tx.studySession.upsert({
    create: { ...key, ...(missions && { missions }) },
    update: {},
    where: { userGoalDate: key },
  });

  await tx.studySessionBlock.updateMany({
    data: { status: "skipped" },
    where: { sessionId: record.id, startedAt: null, status: "pending", stop: null },
  });

  const blocks = await tx.studySessionBlock.findMany({
    orderBy: { position: "asc" },
    where: { sessionId: record.id },
  });

  return { ...record, blocks, goal };
}

/**
 * The goal's record of the day a block was finished on, for settling that day's missions. A block
 * finished on the day it started is in that record already; one finished on a later day gets that
 * day's record, made now with its missions when the learner did nothing else in the goal that day.
 */
export async function openFinishDay({
  blockId,
  userId,
}: {
  blockId: string;
  userId: string;
}): Promise<string | null> {
  const block = await prisma.studySessionBlock.findFirst({
    select: {
      completedAt: true,
      finishedOn: true,
      session: { select: { goal: true, id: true, localDate: true } },
      status: true,
    },
    where: { id: blockId, session: { userId } },
  });

  const goal = block?.session.goal;
  const finishedOn = block && getBlockFinishDay({ block, goal: goal ?? null });

  const plan = goal
    ? await prisma.plan.findUnique({ select: { inputsKey: true }, where: { goalId: goal.id } })
    : null;

  // A plan still laid out on dates keeps the block in the day that planned it, as it always did.
  if (
    !block ||
    !goal ||
    !finishedOn ||
    !hasSavedPath(plan?.inputsKey ?? null) ||
    finishedOn.getTime() === block.session.localDate.getTime()
  ) {
    return block?.session.id ?? null;
  }

  const now = block.completedAt ?? new Date();
  return (await openGoalDay({ goal, localDate: finishedOn, now })) ?? block.session.id;
}

/**
 * Makes the goal's record of a local day with that day's missions when it has none, for a write
 * outside a stop's start: an activity outside the set, or a finish on a later day than its start.
 * Returns the record's id; null for a goal with nothing next, such as while its plan is built.
 */
export async function openGoalDay({
  goal,
  localDate,
  now,
}: {
  goal: Goal;
  localDate: Date;
  now: Date;
}): Promise<string | null> {
  const day = { goalId: goal.id, localDate, userId: goal.userId };
  const saved = await prisma.studySession.findUnique({ where: { userGoalDate: day } });

  if (saved) {
    return saved.id;
  }

  const next = await loadGoalNext({ goal, now });

  if (!next) {
    return null;
  }

  const missions = await loadMissionDocument({ goal, next, now });
  await prisma.studySession.createMany({ data: [{ ...day, missions }], skipDuplicates: true });

  const record = await prisma.studySession.findUnique({ where: { userGoalDate: day } });
  return record?.id ?? null;
}

/** Adds a block at the end of the day's record, where the stop that starts it will find it. */
export async function appendBlock(
  tx: TransactionClient,
  { block, record }: { block: StopBlockData; record: StudySessionRow },
): Promise<StudySessionRow> {
  const position = Math.max(-1, ...record.blocks.map((row) => row.position)) + 1;

  const created = await tx.studySessionBlock.create({
    data: { ...block, position, sessionId: record.id },
  });

  return { ...record, blocks: [...record.blocks, created] };
}
