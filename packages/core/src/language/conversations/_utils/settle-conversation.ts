import "server-only";
import { type LearningEventKind, type StudySessionBlock, type TransactionClient } from "@zoonk/db";
import { MS_PER_SECOND } from "@zoonk/utils/date";
import { isJsonObject } from "@zoonk/utils/json";
import { CHECKPOINT_LEDGER_KINDS } from "../../../checkpoints/_utils/checkpoint-results";
import { unchanged, writeLearnerChange } from "../../../learner/_utils/write-learner-change";
import { grantGlasses } from "../../../milestones/grant-glasses";
import { getBlockElapsedMs, pausedBlockTiming } from "../../../sessions/_utils/block-timing";
import { completePlanItem } from "../../../sessions/_utils/plan-items";
import {
  type ProgressChange,
  applySessionProgress,
} from "../../../sessions/_utils/session-progress";
import { readBlockPayload } from "../../../sessions/block-payload";
import { type CheckpointKind, getAnswersEnergyDelta } from "../../../sessions/brain-power";
import { oweBlockCompletion } from "../../../sessions/settle-owed-session-day";
import { getCompletionEnergyContext } from "../../../stats/completion-energy";
import { recordLearningEvent } from "../../../stats/record-learning-event";
import { type SkillEvidence, addSkillEvidence } from "../../levels/record-language-evidence";
import { getConversationBrainPower } from "../conversation-rules";
import { type WrittenFeedback } from "./conversation-feedback";
import { type ConversationRow, getCheckpointOutcome } from "./conversation-view";

const LEDGER_KINDS = {
  checkpoint: "checkpoint",
  examSpeaking: "mock",
  practice: "conversation",
  speakingMock: "mock",
} as const satisfies Record<ConversationRow["kind"], LearningEventKind>;

type ConversationSettlement = {
  checkpointKind: CheckpointKind;
  feedback: WrittenFeedback | null;
  objectives: number;
  objectivesMet: string[];
  row: ConversationRow;
  speakingEvidence: SkillEvidence | null;
  spokenSeconds: number;
  reviewRunId: string;
  timeZone: string;
  usedHelp: boolean;
  userId: string;
};

function getLessonKind({
  checkpointKind,
  row,
}: Pick<ConversationSettlement, "checkpointKind" | "row">) {
  if (row.kind === "checkpoint") {
    return CHECKPOINT_LEDGER_KINDS[checkpointKind];
  }

  return row.kind === "speakingMock" || row.kind === "examSpeaking" ? row.kind : null;
}

async function findBlockContext(tx: TransactionClient, studyBlockId: string | null) {
  if (!studyBlockId) {
    return null;
  }

  /** Queue changes take the block before a linked conversation and can replace its payload. */
  await tx.$queryRaw`
    SELECT id FROM study_session_blocks WHERE id = ${studyBlockId}::uuid FOR UPDATE
  `;

  return tx.studySessionBlock.findUnique({ where: { id: studyBlockId } });
}

async function finishConversationPlanItem(
  tx: TransactionClient,
  input: {
    completedAt: Date;
    passed: boolean | undefined;
    payload: ReturnType<typeof readBlockPayload> | null;
    planItemId: string | null;
    userId: string;
  },
) {
  const { completedAt, passed, payload, planItemId, userId } = input;

  if (
    planItemId &&
    (passed ||
      payload?.checkpoint?.unitCall ||
      payload?.checkpoint?.weeklyActivity === "conversation")
  ) {
    await completePlanItem(tx, { now: completedAt, planItemId, userId });
  }
}

async function settleFulfilledUnitCall(
  tx: TransactionClient,
  {
    now,
    payload,
    row,
    userId,
  }: {
    now: Date;
    payload: ReturnType<typeof readBlockPayload> | null;
    row: ConversationRow;
    userId: string;
  },
) {
  if (!row.startedAt || !row.goalId || !row.chapterId || payload?.checkpoint?.unitCall) {
    return;
  }

  const item = await tx.planItem.findFirst({
    select: { id: true },
    where: {
      chapterId: row.chapterId,
      facts: { gt: 0, path: ["unitCall", "minutes"] },
      kind: "checkpoint",
      plan: { goal: { userId }, goalId: row.goalId },
      status: "todo",
    },
  });

  if (item) {
    await completePlanItem(tx, { now, planItemId: item.id, userId });

    await tx.studySessionBlock.updateMany({
      data: { status: "skipped" },
      where: {
        kind: "checkpoint",
        payload: { equals: item.id, path: ["planItemId"] },
        session: { goalId: row.goalId, userId },
        status: "pending",
      },
    });
  }
}

function readPlanItemId(payload: unknown): string | null {
  const planItemId = isJsonObject(payload) ? payload.planItemId : null;
  return typeof planItemId === "string" ? planItemId : null;
}

/** `glasses` is the pair this call granted, which its story celebrates. */
function getLedgerContentIds({
  block,
  glasses,
  planItemId,
  row,
}: {
  block: StudySessionBlock | null;
  glasses: string | null;
  planItemId: string | null;
  row: ConversationRow;
}): Record<string, string> {
  return {
    conversationId: row.id,
    ...(row.chapterId ? { chapterId: row.chapterId } : {}),
    ...(glasses ? { glasses } : {}),
    ...(planItemId ? { planItemId } : {}),
    ...(block ? { studySessionBlockId: block.id, studySessionId: block.sessionId } : {}),
  };
}

/** Settles once; returns no progress when another request already completed the call. */
export async function settleConversation(
  input: ConversationSettlement,
): Promise<{ brainPower: ProgressChange; energy: ProgressChange } | null> {
  const { checkpointKind, feedback, objectivesMet, row, spokenSeconds, timeZone, userId } = input;

  const checkpoint = getCheckpointOutcome({
    checkpointKind,
    row: { ...row, objectives: input.objectives, objectivesMet },
  });

  const brainPower = getConversationBrainPower({ checkpoint, objectivesMet: objectivesMet.length });
  const missed = input.objectives - objectivesMet.length;

  return writeLearnerChange({ planInputs: true, userId }, async (tx) => {
    const lock = await getCompletionEnergyContext({ timeZone, transaction: tx, userId });
    const block = await findBlockContext(tx, row.studyBlockId);
    const payload = block ? readBlockPayload(block) : null;
    /** Billing and the call keep actual speech; study metrics only count its focused time. */
    const seconds =
      block && payload?.timing
        ? Math.min(
            spokenSeconds,
            Math.floor(getBlockElapsedMs({ block, now: lock.completedAt }) / MS_PER_SECOND),
          )
        : spokenSeconds;

    const { count } = await tx.languageConversation.updateMany({
      data: {
        endedAt: lock.completedAt,
        feedback: feedback?.feedback ?? undefined,
        objectivesMet,
        spokenSeconds,
        status: "completed",
        usedHelp: input.usedHelp,
        ...feedback?.provenance,
      },
      where: { id: row.id, reviewRunId: input.reviewRunId, status: "ready" },
    });

    if (count === 0) {
      return unchanged(null);
    }

    const glasses = await grantGlasses(tx, { glasses: "heart", userId });

    const progress = await applySessionProgress(tx, {
      completion: true,
      delta: {
        brainPower,
        correctAnswers: objectivesMet.length,
        energyDelta: getAnswersEnergyDelta({ correct: objectivesMet.length, incorrect: missed }),
        incorrectAnswers: missed,
        seconds,
      },
      lock,
      userId,
    });

    const planItemId = block ? readPlanItemId(block.payload) : null;

    await recordLearningEvent(tx, {
      brainPower,
      contentIds: getLedgerContentIds({ block, glasses, planItemId, row }),
      correctAnswers: objectivesMet.length,
      endedAt: lock.completedAt,
      energyDelta: getAnswersEnergyDelta({ correct: objectivesMet.length, incorrect: missed }),
      goalId: row.goalId,
      incorrectAnswers: missed,
      kind: LEDGER_KINDS[row.kind],
      lessonKind: getLessonKind({ checkpointKind, row }),
      seconds,
      startedAt: row.startedAt ?? lock.completedAt,
      timeZone,
      titleSnapshot: row.titleSnapshot,
      userId,
    });

    const finished =
      block &&
      (await tx.studySessionBlock.updateMany({
        data: {
          brainPower,
          completedAt: lock.completedAt,
          ...(payload && {
            payload: {
              ...payload,
              milestoneReward: {
                bossWon: checkpoint !== null && checkpoint.kind !== "weekly" && checkpoint.passed,
                brainPower: progress.brainPower,
              },
              timing: pausedBlockTiming({ block, now: lock.completedAt }),
            },
          }),
          status: "completed",
        },
        where: { id: block.id, status: { in: ["active", "pending"] } },
      }));

    await finishConversationPlanItem(tx, {
      completedAt: lock.completedAt,
      passed: checkpoint?.passed,
      payload,
      planItemId,
      userId,
    });

    await settleFulfilledUnitCall(tx, { now: lock.completedAt, payload, row, userId });

    // After the plan items: the set this block closes reads them to decide what's left.
    if (block && finished && finished.count > 0) {
      const source = { id: row.id, kind: "conversation" };
      await oweBlockCompletion(tx, { block, source, timeZone, userId });
    }

    if (input.speakingEvidence) {
      await addSkillEvidence(tx, input.speakingEvidence);
    }

    return progress;
  });
}
