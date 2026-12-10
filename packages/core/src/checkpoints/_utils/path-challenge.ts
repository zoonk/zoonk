import "server-only";
import { type TransactionClient, prisma } from "@zoonk/db";
import { safeAsync } from "@zoonk/utils/error";
import { revalidateCacheTags } from "../../cache/revalidate-cache-tags";
import { getAllowanceCacheTag, getGoalsCacheTag } from "../../cache/tags";
import { writeLearnerChange } from "../../learner/_utils/write-learner-change";
import { readUnitCallFact } from "../../plans/_utils/unit-call-fact";
import { LEARN_KINDS } from "../../plans/path/plan-item-rules";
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
import { findLastCheckpointResult } from "./checkpoint-results";
import { type ChallengeBlock, type OwnedChallenge, findChallengeBlock } from "./owned-challenge";

type ReadyPlan = Extract<StopBlockPlan, { status: "ready" }>;
type Started = { blockId: string; sessionId: string };

/** Only a phase's challenge and a language unit's call are on a path: mocks and the Trickster's short fights are stops with no plan item. */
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
  return block?.status === "active" && block.startedAt !== null;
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
export async function loadPathChallenge(challenge: OwnedChallenge) {
  const { item } = challenge;

  const [lastResult, plusRequired, block, stop] = await Promise.all([
    findLastCheckpointResult({ planItemId: item.id, userId: challenge.userId }),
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
    activeBlock: unfinished,
    lastResult,
    plusRequired,
    previewBlock: block,
    status: item.status === "todo" ? allowed : ("done" as const),
  };
}

/** A path's challenge is never a lesson or a mock, so their refusals can't reach it. */
function toRefusal({ status }: StartStudyBlockResult): StartChallengeResult {
  switch (status) {
    case "signUpRequired":
      return { status };
    case "blockFinished":
    case "plusRequired":
    case "questionsNeeded":
    case "unauthorized":
      return { status };
    case "lessonRefused":
    case "needsChoice":
    case "notFound":
    case "preparing":
    case "ready":
      return { status: "notFound" };
    default:
      return status satisfies never;
  }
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
      status: "active",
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
    timeZone: facts.timeZone,
    tx,
    userId,
  });

  if (outcome.status !== "ready") {
    throw new StudyBlockStartUnchangedError(outcome);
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

  const { data: started, error } = await safeAsync(() =>
    writeLearnerChange({ lockPlanIds: [facts.planId], userId }, async (tx) => {
      if (!saved) {
        return startOffSet(tx, { challenge, facts, input, missions, plan });
      }

      const outcome = await startSetStop(tx, {
        afterWriting: input.afterWriting ?? false,
        goal,
        missions,
        now,
        plan: saved.blockId ? null : plan,
        projected: null,
        setId: saved.setId,
        stopKey: stop.key,
        timeZone: input.timeZone,
      });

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
    destination: { blockId: started.blockId, sessionId: started.sessionId },
    status: "ready",
  };
}
