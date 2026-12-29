import "server-only";
import { type StudySessionBlock, db, foundRow, matching, tables } from "@zoonk/db";
import { unchanged, writeLearnerChange } from "../../learner/_utils/write-learner-change";
import { loadBlockGoalNext } from "../../stops/_utils/block-goal-next";
import { getNextHold } from "../../stops/_utils/next-hold";
import { readBlockPayload } from "../block-payload";
import { type FinishStudyBlockResult } from "../finish-study-block";
import { getDayMissions } from "../missions/get-day-missions";
import { basicStory, doneBeat } from "../story-facts";
import { NO_ANSWERS_RESULT } from "./block-completion";
import { pausedBlockTiming } from "./block-timing";
import { keepBlockStory, withLiveAwards } from "./completion-story";
import { type StudySessionRow } from "./study-session-access";

function emptyStory(block: StudySessionBlock) {
  return basicStory({
    completionId: block.id,
    opening: doneBeat({
      brainPower: 0,
      completionId: block.id,
      correct: 0,
      easier: readBlockPayload(block).easyRoundId !== undefined,
      taskKind: block.kind,
      total: 0,
    }),
  });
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
    const settled = await writeLearnerChange({ planInputs: true, userId }, async (tx) => {
      const { rowCount } = await tx
        .update(tables.studySessionBlocks)
        .set({
          completedAt: now,
          payload: {
            ...payload,
            checkpointAbandoned: true,
            story: emptyStory(block),
            timing: pausedBlockTiming({ block, now }),
          },
          status: "skipped",
        })
        .where(matching.studySessionBlocks({ id: block.id, status: "active" }));

      return Boolean(rowCount) || unchanged(false);
    });

    if (!settled) {
      const current = foundRow(
        await db.query.studySessionBlocks.findFirst({ where: { id: block.id } }),
      );

      return readBlockPayload(current).checkpointAbandoned
        ? finishNeutralMoment({ block: current, session, timeZone, userId })
        : { status: "blockFinished" };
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
  const held = goalNext ? getNextHold(goalNext) : null;

  const story = await withLiveAwards({
    completedAt: stored.completedAt,
    story: stored.story ?? emptyStory(block),
    timeZone,
    userId,
  });

  return {
    completion: {
      ...NO_ANSWERS_RESULT,
      blockId: block.id,
      ceremony: null,
      certificates: [],
      completedMissions: [],
      goalId: goal.goalId,
      ...(goalNext && { goalNext }),
      held,
      milestones: [],
      missions,
      onboardingMissions: null,
      reached: { energy: null, level: null },
      sessionId: session.id,
      story,
    },
    status: "ready",
  };
}
