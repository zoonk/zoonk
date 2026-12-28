import "server-only";
import { type Goal, type TransactionClient, eq, foundRow, sql, tables } from "@zoonk/db";
import { type AnytimeMockSetup } from "../../exams/mocks/_utils/anytime-mock-setup";
import { oweMockPaper } from "../../exams/mocks/_utils/mock-supply-request";
import { oweFollowUps } from "../../follow-ups/owe-follow-ups";
import { isReviewOff } from "../../plans/path/study-choices";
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
import { withTurn } from "./dated-mocks";
import { appendBlock, ensureDayRecord } from "./day-record";
import { type PathFacts, countStudied, loadPathFacts } from "./path-facts";
import { hasReturned } from "./returning-lesson";
import {
  type MistakesInputs,
  findStageMistakes,
  loadEligibleMistakes,
  pickStageMistakes,
  toMistakesBlock,
} from "./stage-mistakes";
import { type StopBlockPlan } from "./stop-block-plan";
import { findStopTarget } from "./stop-target";

type ReadyPlan = Extract<StopBlockPlan, { status: "ready" }>;

export type StopStart = {
  goal: Goal;
  /** The fewest questions a fight starts with. */
  minQuestions: number;
  /** The day's missions, picked before the transaction when the day has no record yet. */
  missions: MissionDocument | null;
  /** What picks a stage's mistakes, for a start of them. */
  mistakes?: MistakesInputs;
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
  const { goal, minQuestions, timeZone } = start;

  const started = await startBlockInTransaction({
    blockId,
    input: { timeZone },
    minQuestions,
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
  const block = await tx.query.studySessionBlocks.findFirst({
    where: { id: blockId },
    with: { session: { ...STUDY_SESSION_INCLUDE } },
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

  if (
    !facts ||
    !target ||
    target.kind === "changed" ||
    target.kind === "mistakes" ||
    target.kind === "review" ||
    target.kind === "turn"
  ) {
    return { status: "changed" };
  }

  if (
    target.kind === "returning" &&
    (await hasReturned({ client: tx, returning: target.returning, userId: start.goal.userId }))
  ) {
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
 * Starts the mistakes a stage offers at its start, or goes on with the goal's run under way, whichever
 * stage it began in. The offer is checked again and its mistakes picked here, under the learner's
 * lock, and the stage's claim is unique, so two starts make one run.
 */
export async function startStageMistakes(
  tx: TransactionClient,
  start: StopStart & { stage: number },
): Promise<StopStartOutcome> {
  const { goal, mistakes: inputs, stage } = start;
  const facts = await loadStartFacts(tx, start);
  const found = facts && (await findStageMistakes({ client: tx, facts, goal, stage }));

  if (!facts || !found || !inputs) {
    return { status: "changed" };
  }

  if (found.active) {
    return resumeBlock(tx, { blockId: found.active.id, facts, start });
  }

  const eligible = await loadEligibleMistakes({ client: tx, facts, goal, inputs });
  const picked = pickStageMistakes(eligible);

  if (picked.length === 0) {
    return { status: "changed" };
  }

  const { blockId, record } = await createBlock(tx, {
    facts,
    plan: { block: toMistakesBlock({ facts, picked, stage }), starts: true, status: "ready" },
    start,
  });

  return startBlock(tx, { blockId, facts, record, start });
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

  if (!plan || isReviewOff({ settings: facts.settings, today: facts.today })) {
    return { status: "changed" };
  }

  foundRow(
    await tx
      .update(tables.studySessions)
      .set({ reviewClaimedAt: now })
      .where(eq(tables.studySessions.id, day.id))
      .returning({ id: tables.studySessions.id }),
  );

  const record = await appendBlock(tx, { block: plan.block, record: day });
  const blockId = record.blocks.at(-1)?.id ?? "";

  return startBlock(tx, { blockId, facts, record, start });
}

/**
 * Starts the mock the learner dated, or goes on with its sitting, under the learner's lock. Its
 * block joins the day's record as the Review's does, and the turn keeps it with the lessons studied
 * by then, so the plan counts the sitting among the goal's mocks.
 */
export async function startDatedMock(
  tx: TransactionClient,
  start: StopStart,
): Promise<StopStartOutcome> {
  const { plan, stopKey } = start;
  const facts = await loadStartFacts(tx, start);
  const target = facts && findStopTarget({ facts, stopKey });

  if (!facts || target?.kind !== "turn") {
    return { status: "changed" };
  }

  const { turn } = target;

  if (turn.blockId) {
    return resumeBlock(tx, { blockId: turn.blockId, facts, start });
  }

  if (!plan) {
    return { status: "changed" };
  }

  const { blockId, record } = await createBlock(tx, { facts, plan, start });
  const afterLessons = countStudied(facts.items);

  foundRow(
    await tx
      .update(tables.plans)
      .set({
        inputVersion: sql`${tables.plans.inputVersion} + 1`,
        settings: withTurn({
          change: (saved) => ({ ...saved, afterLessons, blockId }),
          settings: facts.settings,
          turnId: turn.id,
        }),
      })
      .where(eq(tables.plans.id, facts.planId))
      .returning({ id: tables.plans.id }),
  );

  const next = facts.turns.find((other) => other.id !== turn.id && other.status !== "over");

  if (next && !next.blockId) {
    await oweMockPaper({
      goal: start.goal,
      paper: { area: null, day: next.day, kind: "full" },
      planned: true,
      tx,
    });
  }

  return startBlock(tx, { blockId, facts, record, start });
}
