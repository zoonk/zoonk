import "server-only";
import { type Goal, type TransactionClient } from "@zoonk/db";
import { type AnytimeMockSetup } from "../../exams/mocks/_utils/anytime-mock-setup";
import { oweFollowUps } from "../../follow-ups/owe-follow-ups";
import {
  StudyBlockStartUnchangedError,
  startBlockInTransaction,
} from "../../sessions/_utils/start-block-transaction";
import {
  STUDY_SESSION_INCLUDE,
  type StudySessionRow,
} from "../../sessions/_utils/study-session-access";
import { isCallCheckpoint, readBlockPayload } from "../../sessions/block-payload";
import { type MissionDocument } from "../../sessions/missions/catalog";
import { appendBlock, ensureDayRecord } from "./day-record";
import { type PathFacts, loadPathFacts } from "./path-facts";
import { type StopBlockPlan } from "./stop-block-plan";
import { findStopTarget } from "./stop-target";

type ReadyPlan = Extract<StopBlockPlan, { status: "ready" }>;

export type StopStart = {
  afterWriting: boolean;
  goal: Goal;
  /** The day's missions, picked before the transaction when the day has no record yet. */
  missions: MissionDocument | null;
  mockSetup?: AnytimeMockSetup;
  now: Date;
  /** The block to start with, built before the transaction; null to go on with the stop's own. */
  plan: ReadyPlan | null;
  stopKey: string;
  timeZone: string | undefined;
};

export type StartedBlock = { blockId: string; sessionId: string; status: "started" };

/** `changed` commits what it settled on the way; a refusal throws, so nothing it wrote stays. */
export type StopStartOutcome = StartedBlock | { status: "changed" };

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
  }: { blockId: string; facts: PathFacts; record: StudySessionRow; start: StopStart },
): Promise<StopStartOutcome> {
  const { afterWriting, goal, timeZone } = start;

  const started = await startBlockInTransaction({
    blockId,
    input: { afterWriting, timeZone },
    mockSetup: start.mockSetup,
    session: record,
    timeZone: facts.timeZone,
    tx,
    userId: goal.userId,
  });

  if (started.status === "blockFinished") {
    return { status: "changed" };
  }

  if (started.status === "preparing") {
    throw new StudyBlockStartUnchangedError(started);
  }

  await oweGoalWork(tx, goal);

  return { blockId, sessionId: record.id, status: "started" };
}

/** Goes on with a block its stop already started, taking the clock back when another block has it. */
async function resumeBlock(
  tx: TransactionClient,
  { blockId, facts, start }: { blockId: string; facts: PathFacts; start: StopStart },
): Promise<StopStartOutcome> {
  const block = await tx.studySessionBlock.findUnique({
    include: { session: { include: STUDY_SESSION_INCLUDE } },
    where: { id: blockId },
  });

  if (!block || block.status !== "active") {
    return { status: "changed" };
  }

  const { session: record } = block;

  const { checkpoint, timing } = readBlockPayload(block);
  const opensCall = isCallCheckpoint({ checkpoint, goalKind: start.goal.kind });

  if (opensCall && block.startedAt === null && !facts.subscribed) {
    throw new StudyBlockStartUnchangedError({ status: "plusRequired" });
  }

  if (opensCall || timing?.activeAt) {
    return { blockId, sessionId: record.id, status: "started" };
  }

  return startBlock(tx, { blockId, facts, record, start });
}

async function createBlock(
  tx: TransactionClient,
  { facts, plan, start }: { facts: PathFacts; plan: ReadyPlan; start: StopStart },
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

function loadStartFacts(
  tx: TransactionClient,
  { goal, now, timeZone }: Pick<StopStart, "goal" | "now" | "timeZone">,
) {
  return loadPathFacts({ client: tx, goal, now, timeZone });
}

/**
 * Starts a stop under the learner's lock, or goes on with it. Two requests at once start one block:
 * the second finds the first one's.
 */
export async function startPathStop(
  tx: TransactionClient,
  start: StopStart,
): Promise<StopStartOutcome> {
  const { plan, stopKey } = start;
  const facts = await loadStartFacts(tx, start);
  const target = facts && findStopTarget({ facts, stopKey });

  if (!facts || !target || target.kind === "changed" || target.kind === "review") {
    return { status: "changed" };
  }

  const active = target.kind === "longTask" ? target.longTask.active : target.active;

  if (active) {
    return resumeBlock(tx, { blockId: active.id, facts, start });
  }

  if (!plan) {
    return { status: "changed" };
  }

  const { blockId, record } = await createBlock(tx, { facts, plan, start });

  return plan.starts
    ? startBlock(tx, { blockId, facts, record, start })
    : { blockId, sessionId: record.id, status: "started" };
}

/**
 * Starts the goal's Review of its local day, claiming it once: a second start goes on with the
 * same block, and a Review already skipped stays gone.
 */
export async function startDailyReview(
  tx: TransactionClient,
  start: StopStart,
): Promise<StopStartOutcome> {
  const { goal, missions, now, plan } = start;
  const facts = await loadStartFacts(tx, start);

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
