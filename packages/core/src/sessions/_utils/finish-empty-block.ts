import "server-only";
import { type StudySessionBlock, prisma } from "@zoonk/db";
import { safeAsync } from "@zoonk/utils/error";
import { markLearnerChanged } from "../../learner/_utils/mark-learner-changed";
import { readBlockPayload } from "../block-payload";
import { type FinishStudyBlockResult } from "../finish-study-block";
import { getMissionBonus } from "../missions";
import { oweDaySettlement } from "../settle-owed-session-day";
import { doneBeat } from "../story-facts";
import { pausedBlockTiming, readFocusedBlockSeconds } from "./block-timing";
import { loadCompletionQueue } from "./completion-queue";
import { keepBlockStory, withLiveAwards } from "./completion-story";
import { settleSessionDay } from "./settle-session-day";
import { type StudySessionRow } from "./study-session-access";

/** Roll back the early learner mark if another request already ended this empty block. */
class EmptyBlockUnchangedError extends Error {
  override name = "EmptyBlockUnchangedError";
}

/** Empty attempts end neutrally, without a verdict or reward. */
export async function finishEmptyBlock({
  block,
  session,
  timeZone,
  userId,
}: {
  block: StudySessionBlock;
  session: StudySessionRow;
  timeZone: string;
  userId: string;
}): Promise<FinishStudyBlockResult> {
  const payload = readBlockPayload(block);
  const now = new Date();

  if (!payload.checkpointAbandoned) {
    const { error } = await safeAsync(() =>
      prisma.$transaction(async (tx) => {
        await markLearnerChanged(tx, { planInputs: true, userId });

        const { count } = await tx.studySessionBlock.updateMany({
          data: {
            completedAt: now,
            payload: {
              ...payload,
              checkpointAbandoned: true,
              story: {
                beats: [
                  doneBeat({
                    brainPower: 0,
                    completionId: block.id,
                    correct: 0,
                    seconds: readFocusedBlockSeconds(block, now),
                    taskKind: block.kind,
                    total: 0,
                  }),
                ],
                completionId: block.id,
                version: 1,
              },
              timing: pausedBlockTiming({ block, now }),
            },
            status: "skipped",
          },
          where: { id: block.id, status: "active" },
        });

        if (count === 0) {
          throw new EmptyBlockUnchangedError("The empty block was already settled");
        }

        await oweDaySettlement(tx, { block, rewardMissions: false, timeZone, userId });
      }),
    );

    if (error instanceof EmptyBlockUnchangedError) {
      const current = await prisma.studySessionBlock.findUniqueOrThrow({ where: { id: block.id } });

      return readBlockPayload(current).checkpointAbandoned
        ? finishNeutralMoment({ block: current, session, timeZone, userId })
        : { status: "blockFinished" };
    }

    if (error) {
      throw error;
    }
  }

  return finishNeutralMoment({ block, session, timeZone, userId });
}

export async function finishNeutralMoment({
  block,
  session,
  timeZone,
  userId,
}: Parameters<typeof finishEmptyBlock>[0]): Promise<FinishStudyBlockResult> {
  const settled = await settleSessionDay({
    blockId: block.id,
    rewardMissions: false,
    sessionId: session.id,
    timeZone,
    userId,
  });

  const [queue, stored] = await Promise.all([
    loadCompletionQueue({ blockId: block.id, sessionId: session.id, timeZone, userId }),
    keepBlockStory({ blockId: block.id, userId }),
  ]);

  const story = await withLiveAwards({
    completedAt: stored.completedAt,
    story: stored.story ?? {
      beats: [
        doneBeat({
          brainPower: 0,
          completionId: block.id,
          correct: 0,
          seconds: readFocusedBlockSeconds(block, stored.completedAt),
          taskKind: block.kind,
          total: 0,
        }),
      ],
      completionId: block.id,
      version: 1,
    },
    userId,
  });

  return {
    completion: {
      ...queue,
      blockId: block.id,
      brainPower: 0,
      capsulesOpened: 0,
      ceremony: null,
      certificates: [],
      checkpoint: null,
      completedMissions: settled.missionResult.completed,
      correct: 0,
      finishedChapter: null,
      fullMeal: { bonus: getMissionBonus(settled.missions), paid: false },
      milestones: [],
      missions: settled.missions,
      netScore: null,
      reached: { energy: null, level: null },
      reminderOffer: null,
      story,
      testOutOffer: null,
      topHyperdrive: 0,
      total: 0,
    },
    status: "ready",
  };
}
