import "server-only";
import { type StudySessionBlock, prisma } from "@zoonk/db";
import { safeAsync } from "@zoonk/utils/error";
import { markLearnerChanged } from "../../learner/_utils/mark-learner-changed";
import { loadBlockGoalNext } from "../../sets/_utils/block-goal-next";
import { loadNextHold } from "../../sets/_utils/next-hold";
import { readBlockPayload } from "../block-payload";
import { type FinishStudyBlockResult } from "../finish-study-block";
import { getDayMissions } from "../missions/get-day-missions";
import { oweBlockCompletion } from "../settle-owed-session-day";
import { doneBeat } from "../story-facts";
import { pausedBlockTiming, readFocusedBlockSeconds } from "./block-timing";
import { keepBlockStory, withLiveAwards } from "./completion-story";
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

        await oweBlockCompletion(tx, { block, rewardMissions: false, timeZone, userId });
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
  const [goal, missions, stored] = await Promise.all([
    loadBlockGoalNext({ blockId: block.id, timeZone }),
    getDayMissions({ session }),
    keepBlockStory({ blockId: block.id, userId }),
  ]);

  const goalNext = goal.next;
  const held = goalNext ? await loadNextHold({ next: goalNext, userId }) : null;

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
      blockId: block.id,
      brainPower: 0,
      capsulesOpened: 0,
      ceremony: null,
      certificates: [],
      checkpoint: null,
      completedMissions: [],
      correct: 0,
      finishedChapter: null,
      goalId: goal.goalId,
      ...(goalNext && { goalNext }),
      held,
      milestones: [],
      missions,
      netScore: null,
      reached: { energy: null, level: null },
      sessionId: session.id,
      story,
      testOutOffer: null,
      topHyperdrive: 0,
      total: 0,
    },
    status: "ready",
  };
}
