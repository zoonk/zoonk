import "server-only";
import { type TransactionClient } from "@zoonk/db";
import { type QuestionBank } from "../../library/items/question-bank";
import { getFightQuestionSkills } from "../checkpoint-minutes";
import { FIGHT_QUESTIONS, selectCheckpointItems } from "../checkpoint-rules";
import { loadBossRecordingItems } from "./boss-recordings";
import { loadCheckpointCandidates } from "./checkpoint-candidates";

/**
 * The questions a fight asks, up to as many as it aims for. A listening-only fight asks whole
 * recordings, so it can hold fewer or more.
 */
export async function loadFightQuestions({
  bank,
  examBlueprintId,
  listeningSkillIds,
  skillIds,
  tx,
  userId,
}: {
  bank: QuestionBank;
  examBlueprintId: string | null;
  listeningSkillIds: ReadonlySet<string>;
  skillIds: readonly string[];
  tx?: TransactionClient;
  userId: string;
}): Promise<{ itemIds: string[]; recordings: boolean }> {
  const asked = getFightQuestionSkills({ listeningSkillIds, skillIds });
  const input = { bank, examBlueprintId, skillIds: asked.skillIds, tx, userId };

  if (asked.recordings) {
    return { itemIds: await loadBossRecordingItems(input), recordings: true };
  }

  const candidates = await loadCheckpointCandidates(input);

  return {
    itemIds: selectCheckpointItems({
      candidates,
      skillIds: asked.skillIds,
      target: FIGHT_QUESTIONS,
    }),
    recordings: false,
  };
}
