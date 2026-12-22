import "server-only";
import { type StudySessionBlock, type TransactionClient, prisma } from "@zoonk/db";
import { getActivityDay } from "../../learner/_utils/activity-day";
import { unchanged, writeLearnerChange } from "../../learner/_utils/write-learner-change";
import { playTemplate } from "../../library/activities/templates/play";
import { type PlayFields, type PlayedSet } from "../../library/instruments/play-contract";
import { recordPlayedParts } from "../../playing/record-played-parts";
import { getCompletionEnergyContext } from "../../stats/completion-energy";
import { type ProgressChange, creditActivity } from "../../stats/credit-activity";
import { settleFinishedStop } from "../../stops/_utils/finish-facts";
import { type BlockPayload, readBlockPayload } from "../block-payload";
import { BRAIN_POWER_BONUS } from "../brain-power";
import { type FinishStudyBlockResult } from "../finish-study-block";
import { oweBlockCompletion } from "../settle-owed-session-day";
import { doneBeat } from "../story-facts";
import { completeBlockMoment } from "./block-completion";
import { getBlockEvents } from "./block-events";
import { getCreditedBlockSeconds, pausedBlockTiming } from "./block-timing";
import { finishNeutralMoment } from "./finish-empty-block";
import { completePlanItem, passOverPlanItem } from "./plan-items";
import { lockSessionAnswerBlock } from "./record-session-attempt";
import { trackBlockCompleted } from "./session-events";
import { buildSkipStory } from "./story-beats";
import { type StudySessionRow } from "./study-session-access";
import { loadWeekBeat } from "./week-beat";

type PlayedBlock = {
  block: StudySessionBlock;
  played: PlayedSet | undefined;
  session: StudySessionRow;
  timeZone: string;
  userId: string;
};

type Settled = { energy: ProgressChange | null; payload: BlockPayload; seconds: number };

/** What a device sends is a claim: it has to name each of the set's parts, once. */
function isWholeSet({ fields, played }: { fields: PlayFields; played: PlayedSet }): boolean {
  const reading = playTemplate.readAnswer?.(fields, { kind: "played", ...played });
  return Boolean(reading?.valid && reading.complete);
}

async function completeItem(
  tx: TransactionClient,
  { now, payload, userId }: { now: Date; payload: BlockPayload; userId: string },
) {
  const itemId = payload.planItemId;

  return itemId
    ? { ...(await completePlanItem(tx, { now, planItemId: itemId, userId })), itemId }
    : null;
}

async function settlePlayedSet(
  tx: TransactionClient,
  {
    block,
    language,
    play,
    session,
    timeZone,
    userId,
  }: Omit<PlayedBlock, "played"> & {
    language: string;
    play: { fields: PlayFields; played: PlayedSet };
  },
): Promise<Settled> {
  const payload = { ...readBlockPayload(block), play };
  const lock = await getCompletionEnergyContext({ timeZone, transaction: tx, userId });
  const now = lock.completedAt;
  const timing = pausedBlockTiming({ block, now });

  const seconds = getCreditedBlockSeconds({
    elapsedMs: timing.elapsedMs,
    estimatedMinutes: block.estimatedMinutes,
  });

  await tx.studySessionBlock.update({
    data: { completedAt: now, payload, status: "completed" },
    where: { id: block.id },
  });

  await recordPlayedParts(tx, {
    answeredAt: now,
    instrument: play.fields.instrument,
    language,
    played: play.played,
    timeZone,
    userId,
  });

  const planItem = await completeItem(tx, { now, payload, userId });
  await oweBlockCompletion(tx, { block, timeZone, userId });

  const [event] = getBlockEvents({
    answers: [],
    block,
    brainPower: play.fields.parts.length * BRAIN_POWER_BONUS.capsuleOpened,
    payload,
    points: [],
    seconds,
  });

  const { brainPower, progress } = await creditActivity(tx, {
    lock,
    rows: [{ ...event, goalId: session.goalId, startedAt: block.startedAt ?? now }],
    timeZone,
    userId,
  });

  // Saved before the finished block and stage are read, whose totals sum their stops' rewards.
  await tx.studySessionBlock.update({ data: { brainPower }, where: { id: block.id } });

  const finish = planItem?.completed
    ? await settleFinishedStop(tx, {
        itemId: planItem.itemId,
        now,
        outcome: "done",
        wasTodo: planItem.wasTodo,
      })
    : null;

  const opening = doneBeat({
    brainPower,
    completionId: block.id,
    correct: 0,
    taskKind: block.kind,
    total: 0,
  });

  const settled = {
    ...payload,
    milestoneReward: { bossWon: false, brainPower: progress.brainPower },
    storyFacts: {
      brainPower: progress.brainPower,
      certificateCodes: planItem?.certificateCodes ?? [],
      energy: progress.energy,
      opening: { ...opening, stage: finish?.stage ?? null },
      ...(finish?.finishedBlock && { finishedBlock: finish.finishedBlock }),
      ...(finish?.finishedGoalId && { finishedGoalId: finish.finishedGoalId }),
      ...(finish?.stageWon && { stageWon: finish.stageWon }),
    },
    timing,
  };

  await tx.studySessionBlock.update({ data: { payload: settled }, where: { id: block.id } });
  return { energy: progress.energy, payload: settled, seconds };
}

async function passOverLockedSet(
  tx: TransactionClient,
  { block, session, timeZone, userId }: Omit<PlayedBlock, "played">,
): Promise<void> {
  const payload = readBlockPayload(block);
  const { planItemId } = payload;
  const now = new Date();
  const wasTodo = planItemId ? await passOverPlanItem(tx, { planItemId, userId }) : false;

  const facts =
    planItemId && wasTodo
      ? await settleFinishedStop(tx, { itemId: planItemId, now, outcome: "skipped", wasTodo })
      : {};

  const completionId = block.id;
  const story = buildSkipStory({ completionId, facts });
  const localDate = getActivityDay({ finishedAt: now, goal: session.goal, timeZone });

  // The iPhone's v2.13.0 draws a story with no screen as a blank one nothing closes.
  const beats =
    story.beats.length > 0
      ? story.beats
      : [await loadWeekBeat({ client: tx, completionId, localDate, userId })];

  await tx.studySessionBlock.update({
    data: {
      payload: {
        ...payload,
        skippedAt: now.toISOString(),
        story: { ...story, beats },
        timing: pausedBlockTiming({ block, now }),
      },
      status: "skipped",
    },
    where: { id: block.id },
  });
}

/**
 * The store builds up to v2.13.0 can't play a set: they show its block as one with nothing left to
 * answer, whose Finish says nothing about playing. That Finish skips the set, so the plan goes on
 * and nothing counts as played.
 */
async function passOverSet(input: PlayedBlock): Promise<FinishStudyBlockResult> {
  const { block, session, userId } = input;

  await writeLearnerChange({ planInputs: true, userId }, async (tx) => {
    await lockSessionAnswerBlock({ blockId: block.id, sessionId: session.id, tx, userId });
    const current = await tx.studySessionBlock.findUnique({ where: { id: block.id } });

    return current?.status === "active"
      ? passOverLockedSet(tx, { ...input, block: current })
      : unchanged(null);
  });

  const current = await prisma.studySessionBlock.findUniqueOrThrow({ where: { id: block.id } });

  // Skipped from the menu instead, it has no story to tell.
  return current.status === "skipped" && readBlockPayload(current).story
    ? finishNeutralMoment({ ...input, block: current })
    : { status: "blockFinished" };
}

/** The set's first finish counts; the same one sent again, or beside it, gets that finish back. */
export async function finishPlayedSet(input: PlayedBlock): Promise<FinishStudyBlockResult> {
  const { block, played, session, timeZone, userId } = input;
  const fields = readBlockPayload(block).play?.fields;

  if (fields && !played && block.status !== "completed") {
    return passOverSet(input);
  }

  if (!fields || block.status === "skipped") {
    return { status: "blockFinished" };
  }

  if (block.status === "active" && !(played && isWholeSet({ fields, played }))) {
    return { status: "unanswered" };
  }

  const first =
    played && session.goal
      ? await settleOnce({ ...input, language: session.goal.language, play: { fields, played } })
      : null;

  if (first) {
    trackBlockCompleted({ block, seconds: first.seconds, session });
  }

  const payload = first?.payload ?? (await readFinishedPayload(block.id));

  if (!payload?.milestoneReward) {
    return { status: "blockFinished" };
  }

  const { after, before } = payload.milestoneReward.brainPower;

  const completion = await completeBlockMoment({
    block,
    brainPowerBefore: before,
    energy: first?.energy ?? null,
    payload,
    result: {
      brainPower: after - before,
      capsulesOpened: 0,
      checkpoint: null,
      correct: 0,
      finishedChapter: null,
      netScore: null,
      topHyperdrive: 0,
      total: 0,
    },
    sessionId: session.id,
    timeZone,
    userId,
  });

  return { completion, status: "ready" };
}

/** Null when the block is no longer open: another request finished it, or the learner skipped it. */
async function settleOnce(input: Parameters<typeof settlePlayedSet>[1]): Promise<Settled | null> {
  const { block, session, userId } = input;

  return writeLearnerChange<Settled | null>({ planInputs: true, userId }, async (tx) => {
    await lockSessionAnswerBlock({ blockId: block.id, sessionId: session.id, tx, userId });
    const current = await tx.studySessionBlock.findUnique({ where: { id: block.id } });

    return current?.status === "active"
      ? settlePlayedSet(tx, { ...input, block: current })
      : unchanged(null);
  });
}

async function readFinishedPayload(blockId: string): Promise<BlockPayload | null> {
  const block = await prisma.studySessionBlock.findUnique({ where: { id: blockId } });
  return block?.status === "completed" ? readBlockPayload(block) : null;
}
