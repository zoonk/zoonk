import "server-only";
import {
  type StudySessionBlock,
  type TransactionClient,
  db,
  eq,
  foundRow,
  tables,
} from "@zoonk/db";
import { type FollowUp } from "../follow-ups/follow-up-contract";
import { oweFollowUps } from "../follow-ups/owe-follow-ups";
import { getActivityDay } from "../learner/_utils/activity-day";
import { awardMilestones } from "../milestones/award-milestones";
import { openFinishDay } from "../stops/_utils/day-record";
import { getBlockMilestoneAwards } from "./_utils/block-completion";
import { keepBlockStory } from "./_utils/completion-story";
import { type BlockPayload, readBlockPayload } from "./block-payload";
import { type MissionCompletionSource, settleMissions } from "./missions/settle-missions";

type OwedDay = Extract<FollowUp, { kind: "settleSessionDay" }>["input"];

async function keepFinishedDay(
  tx: TransactionClient,
  { blockId, timeZone }: { blockId: string; timeZone: string },
): Promise<void> {
  const block = await tx.query.studySessionBlocks.findFirst({
    columns: { completedAt: true, status: true },
    where: { id: blockId },
    with: { session: { columns: {}, with: { goal: { columns: { timezone: true } } } } },
  });

  if (block?.status === "completed" && block.completedAt) {
    const finishedOn = getActivityDay({
      finishedAt: block.completedAt,
      goal: block.session.goal,
      timeZone,
    });

    foundRow(
      await tx
        .update(tables.studySessionBlocks)
        .set({ finishedOn })
        .where(eq(tables.studySessionBlocks.id, blockId))
        .returning({ id: tables.studySessionBlocks.id }),
    );
  }
}

/** Call in the transaction that ended a block: records the work that saves its completion. */
export async function oweBlockCompletion(
  tx: TransactionClient,
  {
    block,
    source,
    timeZone,
    userId,
  }: {
    block: Pick<StudySessionBlock, "id" | "sessionId">;
    /** The activity that finished the block, as its own settlement names it. */
    source?: MissionCompletionSource;
    timeZone: string;
    userId: string;
  },
): Promise<void> {
  const input: OwedDay = { blockId: block.id, sessionId: block.sessionId, source, timeZone };

  await keepFinishedDay(tx, { blockId: block.id, timeZone });

  return oweFollowUps({ db: tx, followUps: [{ input, kind: "settleSessionDay" }], userId });
}

async function awardSavedBlockMilestones({
  payload,
  userId,
}: {
  payload: BlockPayload;
  userId: string;
}) {
  const reward = payload.milestoneReward;
  const facts = payload.storyFacts;

  if (reward || facts?.progress?.length || facts?.brainPower.after) {
    await awardMilestones({ ...getBlockMilestoneAwards({ payload, reward }), userId });
  }
}

/** Recovery for a finish that committed before its request saved the story. */
export async function settleOwedSessionDay(owed: OwedDay & { userId: string }): Promise<void> {
  const { blockId, sessionId, userId } = owed;

  const session = await db.query.studySessions.findFirst({
    columns: {},
    where: { id: sessionId, userId },
    with: {
      blocks: { columns: { id: true, payload: true, status: true }, where: { id: blockId } },
    },
  });

  const block = session?.blocks[0];

  if (block?.status !== "completed") {
    return;
  }

  const payload = readBlockPayload(block);
  const finishDayId = (await openFinishDay({ blockId: block.id, userId })) ?? sessionId;

  await settleMissions({
    blockId: block.id,
    sessionId: finishDayId,
    source: owed.source,
    trackAnalytics: false,
    userId,
  });

  await awardSavedBlockMilestones({ payload, userId });

  if (payload.storyFacts) {
    await keepBlockStory({ blockId: block.id, userId });
  }
}
