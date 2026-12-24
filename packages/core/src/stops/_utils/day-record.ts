import "server-only";
import { type Goal, type TransactionClient, prisma, related } from "@zoonk/db";
import { loadPreparationInputs } from "../../preparation/_utils/load-preparation-inputs";
import { type StudySessionRow } from "../../sessions/_utils/study-session-access";
import { type MissionDocument } from "../../sessions/missions/catalog";
import { loadMissionDocument } from "../../sessions/missions/goal-missions";
import { loadGoalNext, loadPathAgenda } from "./goal-agenda";
import { type PathFacts, type ReadBlueprint } from "./path-facts";
import { type StopBlockData } from "./stop-block-plan";

/**
 * The day's missions for a goal whose record of that day isn't made yet, picked before the write
 * that makes it, since they're read on connections a transaction can't wait for. Null once the
 * record exists: its missions were saved with it.
 */
export async function loadNewDayMissions({
  facts,
  goal,
  now,
  readBlueprint,
}: {
  readBlueprint?: ReadBlueprint;
  facts: PathFacts;
  goal: Goal;
  now: Date;
}): Promise<MissionDocument | null> {
  const saved = await prisma.orm.public.StudySession.where({
    goalId: goal.id,
    localDate: facts.today,
    userId: goal.userId,
  })
    .select("id")
    .first();

  if (saved) {
    return null;
  }

  const next = loadPathAgenda({ client: prisma, facts, goal, now, readBlueprint });

  return loadMissionDocument({
    goal,
    items: facts.items,
    next,
    now,
    readPreparation: async () =>
      loadPreparationInputs({
        blueprint: await readBlueprint?.(),
        goal,
        goalId: goal.id,
        now,
        userId: goal.userId,
      }),
  });
}

/**
 * The record of what a goal's learner did on a local day, made by the first write that needs it
 * with the day's missions.
 */
export async function ensureDayRecord(
  tx: TransactionClient,
  { goal, missions, today }: { goal: Goal; missions: MissionDocument | null; today: Date },
): Promise<StudySessionRow> {
  const key = { goalId: goal.id, localDate: today, userId: goal.userId };

  await tx.orm.public.StudySession.createAndCount([{ ...key, ...(missions && { missions }) }], {
    onConflict: "skip",
  });

  const record = await tx.orm.public.StudySession.where(key).firstOrThrow();

  const blocks = await tx.orm.public.StudySessionBlock.where({ sessionId: record.id })
    .orderBy((row) => row.position.asc())
    .all();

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
  const block = await prisma.orm.public.StudySessionBlock.where({ id: blockId })
    .where((row) => row.session.some({ userId }))
    .select("completedAt", "finishedOn")
    .include("session", (session) => session.select("id", "localDate").include("goal"))
    .first();

  if (!block) {
    return null;
  }

  const { completedAt, finishedOn } = block;
  const session = related(block.session);
  const { goal } = session;

  if (!goal || !finishedOn || finishedOn.getTime() === session.localDate.getTime()) {
    return session.id;
  }

  const now = completedAt ?? new Date();
  return (await openGoalDay({ goal, localDate: finishedOn, now })) ?? session.id;
}

/**
 * Makes the goal's record of a local day with that day's missions when it has none, for a write
 * outside a stop's start: an activity outside the path, or a finish on a later day than its start.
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
  const saved = await prisma.orm.public.StudySession.where(day).select("id").first();

  if (saved) {
    return saved.id;
  }

  const next = await loadGoalNext({ goal, now });

  if (!next) {
    return null;
  }

  const missions = await loadMissionDocument({ goal, next, now });

  await prisma.orm.public.StudySession.createAndCount([{ ...day, missions }], {
    onConflict: "skip",
  });

  const record = await prisma.orm.public.StudySession.where(day).select("id").first();
  return record?.id ?? null;
}

/** Adds a block at the end of the day's record, where the stop that starts it will find it. */
export async function appendBlock(
  tx: TransactionClient,
  { block, record }: { block: StopBlockData; record: StudySessionRow },
): Promise<StudySessionRow> {
  const position = Math.max(-1, ...record.blocks.map((row) => row.position)) + 1;

  const created = await tx.orm.public.StudySessionBlock.create({
    ...block,
    position,
    sessionId: record.id,
    status: "active",
  });

  return { ...record, blocks: [...record.blocks, created] };
}
