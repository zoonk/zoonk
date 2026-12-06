import { getWorkflowMetadata } from "workflow";
import { type ContentAnalytics } from "../_shared/content-analytics";
import {
  type LanguagePair,
  findOwedLevelTestAudioStep,
  listLevelTestPassagesStep,
  settleLevelTestAudioStep,
  voiceLevelTestPassageStep,
} from "./steps/level-test-bank-steps";

export function getLevelTestAudioToken({ language, targetLanguage }: LanguagePair): string {
  return `level-test-audio:${language}:${targetLanguage}`;
}

/**
 * Voices each silent listening passage of a bank that owes audio, one clip per step so a failed
 * clip retries alone and never fails the test, then settles what the bank owes.
 */
async function voiceLevelTestAudio({
  analytics,
  pair,
  workflowRunId,
}: {
  analytics?: ContentAnalytics;
  pair: LanguagePair;
  workflowRunId: string;
}): Promise<void> {
  const owed = await findOwedLevelTestAudioStep(pair);

  if (!owed) {
    return;
  }

  const passages = await listLevelTestPassagesStep(pair);

  await Promise.allSettled(
    passages.map((text) =>
      voiceLevelTestPassageStep({ analytics, language: pair.targetLanguage, text, workflowRunId }),
    ),
  );

  await settleLevelTestAudioStep({ owed, pair });
}

/**
 * Started with `getLevelTestAudioToken` by the bank's write, the level check refill and the daily
 * sweep, so one run at a time voices a bank.
 */
export async function levelTestAudioWorkflow({
  analytics,
  pair,
}: {
  analytics?: ContentAnalytics;
  pair: LanguagePair;
}): Promise<void> {
  "use workflow";

  const { workflowRunId } = getWorkflowMetadata();
  await voiceLevelTestAudio({ analytics, pair, workflowRunId });
}
