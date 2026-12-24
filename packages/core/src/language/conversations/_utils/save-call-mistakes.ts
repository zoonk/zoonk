import "server-only";
import { randomUUID } from "node:crypto";
import { type TransactionClient } from "@zoonk/db";
import { isCefrLevel } from "@zoonk/utils/cefr";
import { toSnapshotInput } from "../../../mistakes/_utils/answer-notebook";
import { toChoiceStep } from "../../../mistakes/_utils/choice-step";
import { type RecordedMistakeSnapshot } from "../../../mistakes/mistake-snapshot";
import { getLevelBand } from "../../levels/skill-level-rules";
import { type ConversationRow } from "./conversation-view";
import { type SentenceMistake } from "./sentence-mistakes";

function toSnapshot(
  { options, ...said }: SentenceMistake,
  row: ConversationRow,
): RecordedMistakeSnapshot {
  const step = toChoiceStep({ id: randomUUID(), options, question: said.question, skillId: null });

  return {
    ...said,
    format: step.kind,
    replay: {
      kind: "lesson",
      lesson: {
        language: row.language,
        // Every client reads a lesson id here; the call's opens no lesson, so none offers one.
        lessonId: row.id,
        level: isCefrLevel(row.level) ? getLevelBand(row.level) : "beginner",
        step,
        targetLanguage: row.targetLanguage,
      },
    },
  };
}

/** In the write that settles the call, which only one request wins, so each is saved once. */
export async function saveCallMistakes(
  tx: TransactionClient,
  {
    mistakes,
    row,
    saidAt,
  }: { mistakes: readonly SentenceMistake[]; row: ConversationRow; saidAt: Date },
): Promise<void> {
  if (mistakes.length > 0) {
    await tx.mistake.createMany({
      data: mistakes.map((mistake) => ({
        conversationId: row.id,
        missedAt: saidAt,
        snapshot: toSnapshotInput(toSnapshot(mistake, row)),
        userId: row.userId,
      })),
    });
  }
}
