import "server-only";
import { randomUUID } from "node:crypto";
import { type TransactionClient, tables } from "@zoonk/db";
import { isCefrLevel } from "@zoonk/utils/cefr";
import { toSnapshotInput } from "../../../mistakes/_utils/answer-notebook";
import { toChoiceStep } from "../../../mistakes/_utils/choice-step";
import { type RecordedMistakeSnapshot } from "../../../mistakes/mistake-snapshot";
import { getLevelBand } from "../../levels/skill-level-rules";
import { type WrittenFeedback } from "./conversation-feedback";
import { type ConversationRow } from "./conversation-view";
import { type SentenceMistake } from "./sentence-mistakes";

function toSnapshot(
  { options, ...said }: SentenceMistake,
  row: ConversationRow,
): RecordedMistakeSnapshot {
  const step = toChoiceStep({
    context: said.context,
    id: randomUUID(),
    options,
    question: said.question,
    skillId: null,
  });

  return {
    ...said,
    // How the learner answered, so their own words are never respelled in another script.
    format: "spoken",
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
    feedback,
    row,
    saidAt,
  }: { feedback: WrittenFeedback | null; row: ConversationRow; saidAt: Date },
): Promise<void> {
  const mistakes = feedback?.mistakes ?? [];

  if (mistakes.length > 0) {
    await tx
      .insert(tables.mistakes)
      .values(
        mistakes.map((mistake) => ({
          conversationId: row.id,
          missedAt: saidAt,
          snapshot: toSnapshotInput(toSnapshot(mistake, row)),
          userId: row.userId,
        })),
      );
  }
}
