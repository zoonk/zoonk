import { type SilentLevelTestPassage } from "@zoonk/core/language/level-test/prepare-level-test-audio";
import { type SilentAudio } from "@zoonk/core/library/language/silent-audio";
import { getWorkflowMetadata } from "workflow";
import { voiceLevelTestPassageStep } from "./steps/level-test-bank-steps";
import { voiceSilentAudioStep } from "./steps/silent-audio-steps";

export const SILENT_AUDIO_TOKEN = "silent-audio";

/**
 * Voices each silent word, sentence and placement passage in its own step, which retries a failed
 * voice.
 */
export async function silentAudioWorkflow({
  items,
  passages = [],
}: {
  items: SilentAudio[];
  passages?: SilentLevelTestPassage[];
}): Promise<number> {
  "use workflow";

  const { workflowRunId } = getWorkflowMetadata();

  const voiced = await Promise.allSettled([
    ...items.map((item) => voiceSilentAudioStep(item)),
    ...passages.map((passage) => voiceLevelTestPassageStep({ ...passage, workflowRunId })),
  ]);

  return voiced.filter((result) => result.status === "fulfilled").length;
}
