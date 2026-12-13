import { type ContentAnalytics } from "../_shared/content-analytics";
import { settle } from "../_shared/workflow-report";
import { voiceSharedClip } from "../audio/voice-shared-clip";
import {
  type LanguagePair,
  findOwedLevelTestAudioStep,
  listLevelTestPassagesStep,
  settleLevelTestAudioStep,
} from "./steps/level-test-bank-steps";

export function getLevelTestAudioToken({ language, targetLanguage }: LanguagePair): string {
  return `level-test-audio:${language}:${targetLanguage}`;
}

/**
 * Voices each silent listening passage of a bank that owes audio on its own, so a failed clip never
 * fails the test, then settles what the bank owes. A passage still silent counts the run as failed
 * only when every voice answered for it: an outage leaves the bank owing, for the next run.
 */
async function voiceLevelTestAudio({
  analytics,
  pair,
}: {
  analytics?: ContentAnalytics;
  pair: LanguagePair;
}): Promise<void> {
  const owed = await findOwedLevelTestAudioStep(pair);

  if (!owed) {
    return;
  }

  const passages = await listLevelTestPassagesStep(pair);

  const voiced = await settle(
    "levelTestPassages",
    passages.map((text) => voiceSharedClip({ analytics, language: pair.targetLanguage, text })),
  );

  await settleLevelTestAudioStep({
    countFailure: voiced.every((result) => result.status === "fulfilled"),
    owed,
    pair,
  });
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

  await voiceLevelTestAudio({ analytics, pair });
}
