import "server-only";
import { type TransactionClient, prisma } from "@zoonk/db";
import { safeAsync } from "@zoonk/utils/error";
import { revalidateCacheTags } from "../../cache/revalidate-cache-tags";
import { getAllowanceCacheTag, getGoalsCacheTag } from "../../cache/tags";
import { writeLearnerChange } from "../../learner/_utils/write-learner-change";
import { readUnitCallFact } from "../../plans/_utils/unit-call-fact";
import { hasSavedPath } from "../../plans/path/compute-path";
import { LEARN_KINDS } from "../../plans/planner/plan-item-rules";
import {
  StudyBlockStartUnchangedError,
  startBlockInTransaction,
} from "../../sessions/_utils/start-block-transaction";
import { STUDY_SESSION_INCLUDE } from "../../sessions/_utils/study-session-access";
import { readBlockPayload } from "../../sessions/block-payload";
import { type StudyBlockStartInput } from "../../sessions/contract";
import { type StartStudyBlockResult } from "../../sessions/start-study-block";
import { appendBlock, ensureDayRecord, loadNewDayMissions } from "../../sets/_utils/day-record";
import { type SetFacts, loadSetFacts } from "../../sets/_utils/set-facts";
import { type StopStart, startSetStop } from "../../sets/_utils/start-in-set";
import { type StopBlockPlan, planStopBlock } from "../../sets/_utils/stop-blocks";
import { type ChallengeStatus } from "../challenge-contract";
import { type StartChallengeResult } from "../start-challenge";
import { needsPlus } from "./challenge-plus";
import { loadResults } from "./load-challenge-day";
import { type ChallengeBlock, type OwnedChallenge, findChallengeBlock } from "./owned-challenge";

type ReadyPlan = Extract<StopBlockPlan, { status: "ready" }>;
type Started = { blockId: string; sessionId: string };

/** A plan saved as a path has no days: its challenges follow its sets, not a calendar. */
export function isOnPath(challenge: Pick<OwnedChallenge, "plan">): boolean {
  return hasSavedPath(challenge.plan.inputsKey);
}

/** Only a phase's challenge and a language unit's call are on a path: mocks and weekly fights are stops with no plan item. */
export function isPathChallenge({ item }: Pick<OwnedChallenge, "item">): boolean {
  return (
    item.kind === "boss" || (item.kind === "checkpoint" && Boolean(readUnitCallFact(item.facts)))
  );
}

/**
 * A phase's challenge is reached once the phase has no lesson left to study, and a unit's call once
 * its unit has none: from then on it's startable, whichever set the learner is in.
 */
function isReached({ item, items }: Pick<OwnedChallenge, "item" | "items">): boolean {
  if (item.status !== "todo") {
    return false;
  }

  return !items.some(
    (other) =>
      LEARN_KINDS.has(other.kind) &&
      other.status === "todo" &&
      (item.kind === "boss" ? other.phase === item.phase : other.chapterId === item.chapterId),
  );
}

function isUnfinished(block: ChallengeBlock | null): block is ChallengeBlock {
  return block?.status === "pending" || block?.status === "active";
}

function findOpenStop({ goal, item }: Pick<OwnedChallenge, "goal" | "item">) {
  return prisma.goalSetStop.findFirst({
    select: { id: true },
    where: { planItemId: item.id, set: { finishedAt: null, goalId: goal.id }, status: "todo" },
  });
}

/**
 * What a path's challenge is now, with no day in it: startable while its stop is open or once it's
 * reached, under way while its block is, and startable again after a fight that wasn't won.
 */
export async function loadPathChallengeDay(challenge: OwnedChallenge) {
  const { item } = challenge;

  const [results, plusRequired, block, stop] = await Promise.all([
    loadResults(challenge),
    needsPlus(challenge),
    findChallengeBlock({ challenge }),
    findOpenStop(challenge),
  ]);

  const unfinished = isUnfinished(block) ? block : null;
  const startable = Boolean(stop) || isReached(challenge);

  const open: ChallengeStatus = startable ? "ready" : "upcoming";
  const live: ChallengeStatus = unfinished?.status === "active" ? "started" : open;
  const allowed: ChallengeStatus = plusRequired ? "plusRequired" : live;

  return {
    date: null,
    lastResult: results.get(item.id) ?? null,
    plannedBlock: undefined,
    plusRequired,
    previewBlock: block,
    status: item.status === "todo" ? allowed : ("done" as const),
    todayBlock: unfinished,
    waitReason: null,
  };
}

function toRefusal(result: StartStudyBlockResult): StartChallengeResult {
  if (result.status === "ready" || result.status === "lessonRefused") {
    return { status: "notFound" };
  }

  return result;
}

/** Starts a reached challenge that no open stop holds, in the goal's record of today. */
async function startOffSet(
  tx: TransactionClient,
  {
    challenge,
    facts,
    input,
    missions,
    plan,
  }: {
    challenge: OwnedChallenge;
    facts: SetFacts;
    input: StudyBlockStartInput;
    missions: StopStart["missions"];
    plan: ReadyPlan;
  },
): Promise<Started | null> {
  const { goal, item, userId } = challenge;

  const existing = await tx.studySessionBlock.findFirst({
    orderBy: [{ createdAt: "desc" }, { id: "desc" }],
    where: {
      kind: "checkpoint",
      payload: { equals: item.id, path: ["planItemId"] },
      session: { goalId: goal.id, userId },
      status: { in: ["active", "pending"] },
    },
  });

  const day = existing
    ? await tx.studySession.findUnique({
        include: STUDY_SESSION_INCLUDE,
        where: { id: existing.sessionId },
      })
    : await ensureDayRecord(tx, { goal, missions, today: facts.today });

  if (!day) {
    return null;
  }

  const record = existing ? day : await appendBlock(tx, { block: plan.block, record: day });
  const block = existing ?? record.blocks.at(-1);

  if (!block) {
    return null;
  }

  const started = { blockId: block.id, sessionId: record.id };
  const isRunning = block.status === "active" && readBlockPayload(block).timing?.activeAt;

  // A call starts on its own screen, and a fight that's running is gone on with.
  if (!plan.starts || isRunning) {
    return started;
  }

  const outcome = await startBlockInTransaction({
    blockId: block.id,
    input,
    session: record,
    snapshot: null,
    timeZone: facts.timeZone,
    tx,
    userId,
  });

  if (outcome.status !== "ready") {
    throw new StudyBlockStartUnchangedError({ status: outcome.status });
  }

  return started;
}

/**
 * Starts a path's challenge, or goes on with it: through its stop while the open set holds it, and
 * in today's record once it's reached and no open stop holds it. `notToday` means it can't be
 * started yet: its lessons aren't done.
 */
export async function startPathChallenge({
  challenge,
  input,
}: {
  challenge: OwnedChallenge;
  input: StudyBlockStartInput;
}): Promise<StartChallengeResult> {
  const { goal, item, userId } = challenge;
  const now = new Date();
  const facts = await loadSetFacts({ goal, now, timeZone: input.timeZone });
  const event = facts?.items.find((candidate) => candidate.id === item.id);

  const saved = facts?.openSet?.stops.find(
    (stop) => stop.planItemId === item.id && stop.status === "todo",
  );

  if (!facts || !event || (!saved && !isReached(challenge))) {
    return { status: "notToday" };
  }

  const stop = saved
    ? { ...saved, title: saved.titleSnapshot }
    : {
        key: event.key,
        kind: "phaseEvent" as const,
        lessonId: null,
        planItemId: item.id,
        title: null,
      };

  const set = facts.openSet ?? { id: null, number: 0, phase: item.phase, stops: [] };
  const plan = await planStopBlock({ facts, goal, now, set, stop });

  if (plan.status !== "ready") {
    return { status: "notToday" };
  }

  const missions = await loadNewDayMissions({ facts, goal, now });

  const start: StopStart = {
    afterWriting: input.afterWriting ?? false,
    goal,
    missions,
    now,
    plan: saved?.blockId ? null : plan,
    projected: null,
    setId: saved?.setId ?? null,
    stopKey: stop.key,
    timeZone: input.timeZone,
  };

  const { data: started, error } = await safeAsync(() =>
    writeLearnerChange({ lockPlanIds: [facts.planId], userId }, async (tx) => {
      if (!saved) {
        return startOffSet(tx, { challenge, facts, input, missions, plan });
      }

      const outcome = await startSetStop(tx, start);
      return outcome.status === "started" ? outcome : null;
    }),
  );

  if (error instanceof StudyBlockStartUnchangedError) {
    return toRefusal(error.result);
  }

  if (error) {
    throw error;
  }

  if (!started) {
    return { status: "notToday" };
  }

  revalidateCacheTags([getGoalsCacheTag(userId), getAllowanceCacheTag(userId)]);

  return {
    destination: { blockId: started.blockId, kind: "checkpoint", sessionId: started.sessionId },
    status: "ready",
  };
}
