import "server-only";
import {
  type Filter,
  type Goal,
  type TransactionClient,
  db,
  eq,
  foundRow,
  tables,
} from "@zoonk/db";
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
  readAgenda,
  readBlueprint,
}: {
  readAgenda?: () => ReturnType<typeof loadPathAgenda>;
  readBlueprint?: ReadBlueprint;
  facts: PathFacts;
  goal: Goal;
  now: Date;
}): Promise<MissionDocument | null> {
  const saved = await db.query.studySessions.findFirst({
    columns: { id: true },
    where: { goalId: goal.id, localDate: { eq: facts.today }, userId: goal.userId },
  });

  if (saved) {
    return null;
  }

  const next = readAgenda?.() ?? loadPathAgenda({ client: db, facts, goal, now, readBlueprint });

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
  const day = { goalId: goal.id, userId: goal.userId };

  await tx
    .insert(tables.studySessions)
    .values({ ...day, localDate: today, ...(missions && { missions }) })
    .onConflictDoNothing();

  const record = foundRow(
    await tx.query.studySessions.findFirst({
      where: { ...day, localDate: { eq: today } },
      with: { blocks: { orderBy: { position: "asc" } } },
    }),
  );

  return { ...record, goal };
}

/**
 * Claims what a goal offers once a local day, on its first start or skip, so the day doesn't offer
 * it again. Caller must hold the learner's lock.
 */
export async function claimForDay(
  tx: TransactionClient,
  {
    claim,
    day,
    now,
  }: { claim: "mistakesClaimedAt" | "reviewClaimedAt"; day: StudySessionRow; now: Date },
) {
  foundRow(
    await tx
      .update(tables.studySessions)
      .set({ [claim]: day[claim] ?? now })
      .where(eq(tables.studySessions.id, day.id))
      .returning({ id: tables.studySessions.id }),
  );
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
  const block = await db.query.studySessionBlocks.findFirst({
    columns: { completedAt: true, finishedOn: true },
    where: { id: blockId, session: { userId } },
    with: { session: { columns: { id: true, localDate: true }, with: { goal: true } } },
  });

  const goal = block?.session.goal;
  const finishedOn = block?.finishedOn;

  if (
    !block ||
    !goal ||
    !finishedOn ||
    finishedOn.getTime() === block.session.localDate.getTime()
  ) {
    return block?.session.id ?? null;
  }

  const now = block.completedAt ?? new Date();
  return (await openGoalDay({ goal, localDate: finishedOn, now })) ?? block.session.id;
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
  const day = {
    goalId: goal.id,
    localDate: { eq: localDate },
    userId: goal.userId,
  } satisfies Filter<"studySessions">;

  const saved = await db.query.studySessions.findFirst({ columns: { id: true }, where: day });

  if (saved) {
    return saved.id;
  }

  const next = await loadGoalNext({ goal, now });

  if (!next) {
    return null;
  }

  const missions = await loadMissionDocument({ goal, next, now });

  await db
    .insert(tables.studySessions)
    .values({ goalId: goal.id, localDate, missions, userId: goal.userId })
    .onConflictDoNothing();

  const record = await db.query.studySessions.findFirst({ columns: { id: true }, where: day });
  return record?.id ?? null;
}

/** Adds a block at the end of the day's record, where the stop that starts it will find it. */
export async function appendBlock(
  tx: TransactionClient,
  { block, record }: { block: StopBlockData; record: StudySessionRow },
): Promise<StudySessionRow> {
  const position = Math.max(-1, ...record.blocks.map((row) => row.position)) + 1;

  const created = foundRow(
    await tx
      .insert(tables.studySessionBlocks)
      .values({ ...block, position, sessionId: record.id, status: "active" })
      .returning(),
  );

  return { ...record, blocks: [...record.blocks, created] };
}
