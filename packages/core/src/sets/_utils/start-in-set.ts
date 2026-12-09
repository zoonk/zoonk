import "server-only";
import { type Goal, type TransactionClient } from "@zoonk/db";
import { type AnytimeMockSetup } from "../../exams/mocks/_utils/anytime-mock-setup";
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
import { isCallCheckpoint, readBlockPayload } from "../../sessions/block-payload";
import { type MissionDocument } from "../../sessions/missions/catalog";
import { appendBlock, ensureDayRecord } from "./day-record";
import { ensureOpenSet } from "./open-set";
import { type SetFacts, loadSetFacts } from "./set-facts";
import { namesCurrentSet } from "./set-id";
import { settleOpenSet } from "./settle-stop";
import { type StopBlockPlan } from "./stop-blocks";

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
  /** The path read before the transaction, for a plan still laid out on dates; null otherwise. */
  projected: readonly PathItem[] | null;
  setId: string | null;
  stopKey: string;
  timeZone: string | undefined;
};

export type StartedBlock = { blockId: string; sessionId: string; status: "started" };

/** `changed` commits what it settled on the way; a refusal throws, so nothing it wrote stays. */
export type StopStartOutcome = StartedBlock | { status: "changed" };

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
    mockSetup: start.mockSetup,
    session: record,
    timeZone: facts.timeZone,
    tx,
    userId: goal.userId,
  });

  if (started.status === "blockFinished") {
    await settleOpenSet(tx, { goalId: goal.id, now });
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

  if (
    !facts ||
    !stop ||
    stop.status !== "todo" ||
    !namesCurrentSet({ openedBefore: facts.openSet !== null, set: { id: stop.setId }, setId })
  ) {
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
 * opens the set first when the goal has none. A lesson that can't be served leaves the path with
 * it, so the next set doesn't offer it again.
 */
export async function passOverStop(
  tx: TransactionClient,
  {
    goal,
    now,
    projected,
    setId,
    stopKey,
    timeZone,
  }: Pick<StopStart, "goal" | "now" | "projected" | "setId" | "stopKey" | "timeZone">,
): Promise<void> {
  const facts = await loadSetFacts({ client: tx, goal, now, projected, timeZone });
  const set = facts && (await ensureOpenSet(tx, { facts, goal, now }));
  const stop = typeof set === "object" && set?.stops.find((saved) => saved.key === stopKey);

  if (
    !facts ||
    !stop ||
    stop.status !== "todo" ||
    !namesCurrentSet({ openedBefore: facts.openSet !== null, set: { id: stop.setId }, setId })
  ) {
    return;
  }

  await tx.goalSetStop.update({
    data: { finishedAt: now, status: "skipped" },
    where: { id: stop.id },
  });

  if (stop.kind === "lesson" && stop.planItemId) {
    await tx.planItem.updateMany({
      data: { status: "skipped" },
      where: { id: stop.planItemId, status: "todo" },
    });
  }

  await owePath(tx, { facts, goal });
  await settleOpenSet(tx, { goalId: goal.id, now });
}
