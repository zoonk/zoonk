import "server-only";
import { type LearningEvent, type TransactionClient, db, jsonAt } from "@zoonk/db";
import { z } from "zod";
import { type CheckpointKind } from "../../sessions/brain-power";
import { getPassMark, hasPassedCheckpoint } from "../checkpoint-rules";

export const CHECKPOINT_LEDGER_KINDS: Readonly<Record<CheckpointKind, string>> = {
  boss: "boss",
  finalBoss: "finalBoss",
  weekly: "weeklyChallenge",
};

/** The Trickster's fights, as the ledger names them. */
export const FIGHT_LEDGER_KINDS = [CHECKPOINT_LEDGER_KINDS.boss, CHECKPOINT_LEDGER_KINDS.finalBoss];

const contentIdsSchema = z.object({
  planItemId: z.string().optional(),
  studySessionBlockId: z.string().optional(),
  studySessionId: z.string().optional(),
});

export type CheckpointResult = {
  correct: number;
  localDate: Date;
  passed: boolean;
  studySessionBlockId: string | null;
  studySessionId: string | null;
  total: number;
};

function toCheckpointResult(
  event: Pick<LearningEvent, "contentIds" | "correctAnswers" | "incorrectAnswers" | "localDate">,
): CheckpointResult {
  const ids = contentIdsSchema.safeParse(event.contentIds).data ?? {};
  const total = event.correctAnswers + event.incorrectAnswers;

  return {
    correct: event.correctAnswers,
    localDate: event.localDate,
    passed: hasPassedCheckpoint({ correct: event.correctAnswers, passMark: getPassMark(total) }),
    studySessionBlockId: ids.studySessionBlockId ?? null,
    studySessionId: ids.studySessionId ?? null,
    total,
  };
}

export async function findLastCheckpointResult({
  planItemId,
  userId,
  client = db,
}: {
  client?: TransactionClient;
  planItemId: string;
  userId: string;
}): Promise<CheckpointResult | null> {
  const event = await client.query.learningEvents.findFirst({
    orderBy: { endedAt: "desc" },
    where: {
      RAW: (row) => jsonAt(row.contentIds, ["planItemId"]).eq(planItemId),
      endedAt: { isNotNull: true },
      kind: { in: ["checkpoint", "mock"] },
      userId,
    },
  });

  return event ? toCheckpointResult(event) : null;
}
