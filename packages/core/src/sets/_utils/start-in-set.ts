import "server-only";
import { type Goal, type TransactionClient } from "@zoonk/db";
import { oweFollowUps } from "../../follow-ups/owe-follow-ups";
import { type PathItem } from "../../plans/path/path-items";
import {
  StudyBlockStartUnchangedError,
  startBlockInTransaction,
} from "../../sessions/_utils/start-block-transaction";
import {
  STUDY_SESSION_INCLUDE,
  type StudySessionRow,
} from "../../sessions/_utils/study-session-access";
import { readBlockPayload } from "../../sessions/block-payload";
import { type MissionDocument } from "../../sessions/missions/catalog";
import { appendBlock, ensureDayRecord } from "./day-record";
import { ensureOpenSet } from "./open-set";
import { type SetFacts, loadSetFacts } from "./set-facts";
import { settleOpenSet } from "./settle-stop";
import { type StopBlockPlan } from "./stop-blocks";

type ReadyPlan = Extract<StopBlockPlan, { status: "ready" }>;

export type StopStart = {
  afterWriting: boolean;
  goal: Goal;
  /** The day's missions, picked before the transaction when the day has no record yet. */
  missions: MissionDocument | null;
  now: Date;
  /** The block to start with, built before the transaction; null to go on with the stop's own. */
  plan: ReadyPlan | null;
  /** The path read before the transaction, for a plan still laid out on dates; null otherwise. */
  projected: readonly PathItem[] | null;
  setId: string | null;
  stopKey: string;
  timeZone: string | undefined;
};

export type StartedBlock = {
  blockId: string;
  /** The day's record, when this start was its first. */
  opened: StudySessionRow | null;
  sessionId: string;
  status: "started";
};

/** `changed` commits what it settled on the way; a refusal throws, so nothing it wrote stays. */
export type StopStartOutcome = StartedBlock | { status: "changed" };

/** The day's own preparation belonged to a day laid out ahead; a stop owes its goal's instead. */
const oweStopWork: typeof oweFollowUps = ({ followUps, ...owed }) =>
  oweFollowUps({
    ...owed,
    followUps: followUps.filter((followUp) => followUp.kind !== "prepareSession"),
  });

/**
 * A learner's first write on a plan the previous release laid out on dates owes the path that
 * holds every lesson, so the plan is saved in its new order without a job that touches every goal.
 */
export function owePath(
  tx: TransactionClient,
  { facts, goal }: { facts: Pick<SetFacts, "oldLayout">; goal: Goal },
): Promise<void> {
  return facts.oldLayout
    ? oweFollowUps({
        db: tx,
        followUps: [{ input: { goalId: goal.id }, kind: "refreshPath" }],
        userId: goal.userId,
      })
    : Promise.resolve();
}

function oweGoalWork(tx: TransactionClient, goal: Goal) {
  return oweFollowUps({
    db: tx,
    followUps: [{ input: { goalId: goal.id, lessonsAskedAt: null }, kind: "prepareGoalLessons" }],
    userId: goal.userId,
  });
}

async function startBlock(
  tx: TransactionClient,
  {
    blockId,
    facts,
    record,
    start,
  }: { blockId: string; facts: SetFacts; record: StudySessionRow; start: StopStart },
): Promise<StopStartOutcome> {
  const { afterWriting, goal, now, timeZone } = start;

  const started = await startBlockInTransaction({
    blockId,
    input: { afterWriting, timeZone },
    owe: oweStopWork,
    session: record,
    snapshot: null,
    timeZone: facts.timeZone,
    tx,
    userId: goal.userId,
  });

  if (started.status === "preparing") {
    throw new StudyBlockStartUnchangedError({ status: "preparing" });
  }

  if (started.status === "blockFinished") {
    await settleOpenSet(tx, { goalId: goal.id, now });
    return { status: "changed" };
  }

  await oweGoalWork(tx, goal);

  return {
    blockId,
    opened: started.opened ? started.session : null,
    sessionId: record.id,
    status: "started",
  };
}

/** Goes on with a block its stop already started, taking the clock back when another block has it. */
async function resumeBlock(
  tx: TransactionClient,
  { blockId, facts, start }: { blockId: string; facts: SetFacts; start: StopStart },
): Promise<StopStartOutcome> {
  const block = await tx.studySessionBlock.findUnique({
    include: { session: { include: STUDY_SESSION_INCLUDE } },
    where: { id: blockId },
  });

  if (!block || block.status === "completed" || block.status === "skipped") {
    await settleOpenSet(tx, { goalId: start.goal.id, now: start.now });
    return { status: "changed" };
  }

  const { session: record } = block;

  if (block.status === "active" && readBlockPayload(block).timing?.activeAt) {
    return { blockId, opened: null, sessionId: record.id, status: "started" };
  }

  return startBlock(tx, { blockId, facts, record, start });
}

async function createBlock(
  tx: TransactionClient,
  { facts, plan, start }: { facts: SetFacts; plan: ReadyPlan; start: StopStart },
) {
  const day = await ensureDayRecord(tx, {
    goal: start.goal,
    missions: start.missions,
    today: facts.today,
  });

  const record = await appendBlock(tx, { block: plan.block, record: day });
  const blockId = record.blocks.at(-1)?.id ?? "";

  return { blockId, record };
}

/**
 * Starts a stop of the goal's set under the learner's lock: opens the set when the goal has none,
 * then starts the stop's block, or goes on with it.
 */
export async function startSetStop(
  tx: TransactionClient,
  start: StopStart,
): Promise<StopStartOutcome> {
  const { goal, now, plan, projected, setId, stopKey, timeZone } = start;
  const facts = await loadSetFacts({ client: tx, goal, now, projected, timeZone });
  const set = facts && (await ensureOpenSet(tx, { facts, goal, now }));
  const stop = typeof set === "object" && set?.stops.find((saved) => saved.key === stopKey);

  if (!facts || !stop || stop.status !== "todo" || (setId !== null && setId !== stop.setId)) {
    return { status: "changed" };
  }

  await owePath(tx, { facts, goal });

  if (stop.blockId) {
    return resumeBlock(tx, { blockId: stop.blockId, facts, start });
  }

  if (!plan) {
    return { status: "changed" };
  }

  const { blockId, record } = await createBlock(tx, { facts, plan, start });

  await tx.goalSetStop.update({
    data: { blockId, minutes: plan.block.estimatedMinutes },
    where: { id: stop.id },
  });

  return plan.starts
    ? startBlock(tx, { blockId, facts, record, start })
    : { blockId, opened: null, sessionId: record.id, status: "started" };
}

/**
 * Starts the goal's Review of its local day, claiming it once: a second start goes on with the
 * same block, and a Review already skipped stays gone.
 */
export async function startDailyReview(
  tx: TransactionClient,
  start: StopStart,
): Promise<StopStartOutcome> {
  const { goal, missions, now, plan, projected, timeZone } = start;
  const facts = await loadSetFacts({ client: tx, goal, now, projected, timeZone });

  if (!facts) {
    return { status: "changed" };
  }

  const day = await ensureDayRecord(tx, { goal, missions, today: facts.today });

  if (day.reviewClaimedAt) {
    const block = day.blocks.find((row) => readBlockPayload(row).daily);
    return block ? resumeBlock(tx, { blockId: block.id, facts, start }) : { status: "changed" };
  }

  if (!plan) {
    return { status: "changed" };
  }

  await tx.studySession.update({ data: { reviewClaimedAt: now }, where: { id: day.id } });

  const record = await appendBlock(tx, { block: plan.block, record: day });
  const blockId = record.blocks.at(-1)?.id ?? "";

  return startBlock(tx, { blockId, facts, record, start });
}

/**
 * Passes over a stop that has nothing to serve, as if it were skipped, so the set moves on. It
 * opens the set first when the goal has none.
 */
export async function passOverStop(
  tx: TransactionClient,
  {
    goal,
    now,
    projected,
    stopKey,
    timeZone,
  }: Pick<StopStart, "goal" | "now" | "projected" | "stopKey" | "timeZone">,
): Promise<void> {
  const facts = await loadSetFacts({ client: tx, goal, now, projected, timeZone });
  const set = facts && (await ensureOpenSet(tx, { facts, goal, now }));
  const stop = typeof set === "object" && set?.stops.find((saved) => saved.key === stopKey);

  if (!facts || !stop || stop.status !== "todo") {
    return;
  }

  await tx.goalSetStop.update({
    data: { finishedAt: now, status: "skipped" },
    where: { id: stop.id },
  });

  await owePath(tx, { facts, goal });
  await settleOpenSet(tx, { goalId: goal.id, now });
}
