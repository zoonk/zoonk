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
export async function voiceLevelTestAudio({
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

  await settleLevelTestAudioStep({ audioFailures: owed.audioFailures, pair });
}

/** The daily sweep's try at a bank whose passages a run couldn't all voice. */
export async function levelTestAudioWorkflow({ pair }: { pair: LanguagePair }): Promise<void> {
  "use workflow";

  const { workflowRunId } = getWorkflowMetadata();
  await voiceLevelTestAudio({ pair, workflowRunId });
}
