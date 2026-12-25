import "server-only";
import {
  type LearningEventKind,
  type StudySessionBlock,
  type TransactionClient,
  matching,
  sql,
  tables,
} from "@zoonk/db";
import { MS_PER_SECOND } from "@zoonk/utils/date";
import { isJsonObject } from "@zoonk/utils/json";
import { CHECKPOINT_LEDGER_KINDS } from "../../../checkpoints/_utils/checkpoint-results";
import { adoptStudyZone } from "../../../learner/_utils/goal-time-zone";
import { unchanged, writeLearnerChange } from "../../../learner/_utils/write-learner-change";
import { grantGlasses } from "../../../milestones/grant-glasses";
import { settleOnboardingMissions } from "../../../onboarding-missions/settle-onboarding-missions";
import { getBlockElapsedMs, pausedBlockTiming } from "../../../sessions/_utils/block-timing";
import { completePlanItem } from "../../../sessions/_utils/plan-items";
import { readBlockPayload } from "../../../sessions/block-payload";
import { type CheckpointKind, getAnswersEnergyDelta } from "../../../sessions/brain-power";
import { oweBlockCompletion } from "../../../sessions/settle-owed-session-day";
import { getCompletionEnergyContext } from "../../../stats/completion-energy";
import { type ProgressChange, creditActivity } from "../../../stats/credit-activity";
import { settleFinishedStop } from "../../../stops/_utils/finish-facts";
import { type SkillEvidence, addSkillEvidence } from "../../levels/record-language-evidence";
import { getConversationBrainPower } from "../conversation-rules";
import { type CallEnding } from "./call-ending";
import { type WrittenFeedback } from "./conversation-feedback";
import { type ConversationRow, getCheckpointOutcome } from "./conversation-view";
import { saveCallMistakes } from "./save-call-mistakes";

const LEDGER_KINDS = {
  checkpoint: "checkpoint",
  examSpeaking: "mock",
  practice: "conversation",
  speakingMock: "mock",
} as const satisfies Record<ConversationRow["kind"], LearningEventKind>;

type ConversationSettlement = {
  checkpointKind: CheckpointKind;
  feedback: WrittenFeedback | null;
  testParts: number | null;
  spoke: boolean;
  unitEvidence: boolean;
  objectivesMet: string[];
  row: ConversationRow;
  speakingEvidence: SkillEvidence | null;
  spokenSeconds: number;
  reviewRunId: string;
  timeZone: string;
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
  await tx.execute(sql`
    SELECT id FROM study_session_blocks WHERE id = ${studyBlockId}::uuid FOR UPDATE
  `);

  return tx.query.studySessionBlocks
    .findFirst({ where: { id: studyBlockId } })
    .then((row) => row ?? null);
}

/** The unit's closer this call ends: the stop it was started from, else the one waiting in its chapter. */
async function findUnitCloserId(
  tx: TransactionClient,
  { planItemId, row, userId }: { planItemId: string | null; row: ConversationRow; userId: string },
): Promise<string | null> {
  if (planItemId || !row.startedAt || !row.goalId || !row.chapterId) {
    return planItemId;
  }

  const item = await tx.query.planItems.findFirst({
    columns: { id: true },
    where: {
      chapterId: row.chapterId,
      kind: "checkpoint",
      plan: { goal: { userId }, goalId: row.goalId },
      status: { in: ["todo", "skipped"] },
    },
  });

  return item?.id ?? null;
}

/** Any finished call ends its stop, whatever it met, and keeps what it ended for its result. */
async function settleCallStop(
  tx: TransactionClient,
  {
    eventId,
    now,
    planItemId,
    row,
    userId,
  }: {
    eventId: string;
    now: Date;
    planItemId: string | null;
    row: ConversationRow;
    userId: string;
  },
): Promise<void> {
  const itemId = await findUnitCloserId(tx, { planItemId, row, userId });
  const item = itemId ? await completePlanItem(tx, { now, planItemId: itemId, userId }) : null;

  if (!itemId || !item?.completed) {
    return;
  }

  const { finishedBlock = null, stageWon = null } = await settleFinishedStop(tx, {
    itemId,
    now,
    outcome: "done",
    wasTodo: item.wasTodo,
  });

  await tx.execute(sql`
    UPDATE learning_events
    SET content_ids = content_ids || jsonb_build_object('ending', ${JSON.stringify({ finishedBlock, stageWon } satisfies CallEnding)}::jsonb)
    WHERE id = ${eventId}::uuid
  `);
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
  const { checkpointKind, feedback, objectivesMet, row, spokenSeconds, userId } = input;

  const checkpoint = getCheckpointOutcome({
    checkpointKind,
    kind: row.kind,
    unitEvidence: input.unitEvidence,
  });

  const partsMet = input.testParts === null ? 0 : objectivesMet.length;

  const brainPower = getConversationBrainPower({
    checkpoint,
    spoke: input.spoke,
    testParts: input.testParts === null ? null : partsMet,
  });

  // A checkpoint call counts as one question, passed or not, so the ledger's fight results read it.
  const passed = checkpoint ? Number(checkpoint.passed) : null;
  const correct = passed ?? partsMet;
  const missed = passed === null ? (input.testParts ?? 0) - partsMet : 1 - passed;

  return writeLearnerChange({ planInputs: true, userId }, async (tx) => {
    const timeZone = await adoptStudyZone(tx, {
      goalId: row.goalId,
      now: new Date(),
      timeZone: input.timeZone,
      userId,
    });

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

    const count =
      (
        await tx
          .update(tables.languageConversations)
          .set({
            endedAt: lock.completedAt,
            feedback: feedback?.feedback ?? undefined,
            objectivesMet,
            spoke: input.spoke,
            spokenSeconds,
            status: "completed",
            unitEvidence: input.unitEvidence,
            ...feedback?.provenance,
          })
          .where(
            matching.languageConversations({
              id: row.id,
              reviewRunId: input.reviewRunId,
              status: "ready",
            }),
          )
      ).rowCount ?? 0;

    if (count === 0) {
      return unchanged(null);
    }

    await saveCallMistakes(tx, { feedback, row, saidAt: lock.completedAt });

    const glasses = await grantGlasses(tx, { glasses: "heart", userId });

    const planItemId = block ? readPlanItemId(block.payload) : null;

    const credit = await creditActivity(tx, {
      lock,
      rows: [
        {
          brainPower,
          contentIds: getLedgerContentIds({ block, glasses, planItemId, row }),
          correctAnswers: correct,
          energyDelta: getAnswersEnergyDelta({ correct, incorrect: missed }),
          goalId: row.goalId,
          incorrectAnswers: missed,
          kind: LEDGER_KINDS[row.kind],
          lessonKind: getLessonKind({ checkpointKind, row }),
          seconds,
          startedAt: row.startedAt ?? lock.completedAt,
          titleSnapshot: row.titleSnapshot,
        },
      ],
      timeZone,
      userId,
    });

    const finished =
      block &&
      (await tx
        .update(tables.studySessionBlocks)
        .set({
          brainPower: credit.brainPower,
          completedAt: lock.completedAt,
          ...(payload && {
            payload: {
              ...payload,
              milestoneReward: {
                bossWon: checkpoint !== null && checkpoint.kind !== "weekly" && checkpoint.passed,
                brainPower: credit.progress.brainPower,
              },
              timing: pausedBlockTiming({ block, now: lock.completedAt }),
            },
          }),
          status: "completed",
        })
        .where(matching.studySessionBlocks({ id: block.id, status: "active" })));

    await settleCallStop(tx, {
      eventId: credit.events[0].id,
      now: lock.completedAt,
      planItemId,
      row,
      userId,
    });

    if (block && finished?.rowCount) {
      const source = { id: row.id, kind: "conversation" };
      await oweBlockCompletion(tx, { block, source, timeZone, userId });
    }

    if (input.speakingEvidence) {
      await addSkillEvidence(tx, input.speakingEvidence);
    }

    await settleOnboardingMissions(tx, { userId });
    return credit.progress;
  });
}
