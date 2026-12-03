import "server-only";
import { type StudySessionBlock, type TransactionClient, prisma } from "@zoonk/db";
import { MS_PER_MINUTE, MS_PER_SECOND } from "@zoonk/utils/date";
import { safeAsync } from "@zoonk/utils/error";
import { markLearnerChanged } from "../../learner/_utils/mark-learner-changed";
import { getCompletionEnergyContext } from "../../stats/completion-energy";
import { recordLearningEvent } from "../../stats/record-learning-event";
import { readBlockPayload } from "../block-payload";
import { getBlockMinutes } from "../daily-goal";
import { type FinishStudyBlockResult } from "../finish-study-block";
import { oweDaySettlement } from "../settle-owed-session-day";
import { doneBeat } from "../story-facts";
import { pausedBlockTiming, readFocusedBlockSeconds } from "./block-timing";
import { finishEmptyBlock, finishNeutralMoment } from "./finish-empty-block";
import { completePlanItem, isPlanItemFinished } from "./plan-items";
import { type ProgressLock, applySessionProgress } from "./session-progress";
import { type StudySessionRow } from "./study-session-access";

type MapFinish = {
  block: StudySessionBlock;
  session: StudySessionRow;
  timeZone: string;
  userId: string;
};

class MapReviewUnchangedError extends Error {
  override name = "MapReviewUnchangedError";
}

async function recordMapReview(tx: TransactionClient, input: MapFinish, lock: ProgressLock) {
  const { block, session, timeZone, userId } = input;
  const payload = readBlockPayload(block);
  const timing = pausedBlockTiming({ block, now: lock.completedAt });

  const minutes = getBlockMinutes({
    completedAt: lock.completedAt,
    estimatedMinutes: block.estimatedMinutes ?? 0,
    startedAt: new Date(lock.completedAt.getTime() - timing.elapsedMs),
  });

  const seconds = Math.round((minutes * MS_PER_MINUTE) / MS_PER_SECOND);

  await tx.studySessionBlock.update({
    data: { completedAt: lock.completedAt, payload: { ...payload, timing }, status: "completed" },
    where: { id: block.id },
  });

  const delta = { brainPower: 0, correctAnswers: 0, energyDelta: 0, incorrectAnswers: 0, seconds };

  await applySessionProgress(tx, { completion: true, delta, lock, userId });

  await recordLearningEvent(tx, {
    ...delta,
    contentIds: { studySessionBlockId: block.id, studySessionId: session.id },
    endedAt: lock.completedAt,
    goalId: session.goalId,
    kind: "review",
    lessonKind: "mapReview",
    startedAt: block.startedAt ?? lock.completedAt,
    timeZone,
    titleSnapshot: null,
    userId,
  });

  const { planItemId } = payload;

  const planItem =
    planItemId && (await isPlanItemFinished(tx, { block, planItemId }))
      ? await completePlanItem(tx, { now: lock.completedAt, planItemId, userId })
      : null;

  const storyFacts = {
    brainPower: { after: 0, before: 0 },
    certificateCodes: planItem?.certificateCodes ?? [],
    energy: { after: 0, before: 0 },
    opening: doneBeat({
      brainPower: 0,
      completionId: block.id,
      correct: 0,
      seconds: readFocusedBlockSeconds(block, lock.completedAt) === null ? null : seconds,
      taskKind: block.kind,
      total: 0,
    }),
  };

  await tx.$executeRaw`
    UPDATE study_session_blocks
    SET payload = payload || jsonb_build_object('storyFacts', ${JSON.stringify(storyFacts)}::jsonb)
    WHERE id = ${block.id}::uuid
  `;

  await oweDaySettlement(tx, { block, rewardMissions: false, timeZone, userId });
}

export async function finishMapReview({
  showsMapReview,
  ...input
}: MapFinish & { showsMapReview?: boolean }): Promise<FinishStudyBlockResult> {
  const { block, timeZone, userId } = input;

  if (block.status === "completed") {
    return finishNeutralMoment(input);
  }

  if (!showsMapReview || readBlockPayload(block).checkpointAbandoned) {
    return finishEmptyBlock(input);
  }

  const { error } = await safeAsync(() =>
    prisma.$transaction(async (tx) => {
      await markLearnerChanged(tx, { planInputs: true, userId });

      const lock = await getCompletionEnergyContext({ timeZone, transaction: tx, userId });

      await tx.$queryRaw`SELECT id FROM study_session_blocks WHERE id = ${block.id}::uuid FOR UPDATE`;
      const current = await tx.studySessionBlock.findUnique({ where: { id: block.id } });

      if (current?.status !== "active") {
        throw new MapReviewUnchangedError("The map review is no longer active");
      }

      await recordMapReview(tx, { ...input, block: current }, lock);
    }),
  );

  if (error instanceof MapReviewUnchangedError) {
    const current = await prisma.studySessionBlock.findUnique({ where: { id: block.id } });

    return current?.status === "completed" || readBlockPayload(current ?? block).checkpointAbandoned
      ? finishNeutralMoment(input)
      : { status: "blockFinished" };
  }

  if (error) {
    throw error;
  }

  return finishNeutralMoment(input);
}
