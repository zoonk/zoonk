import { type SilentAudio } from "@zoonk/core/library/language/silent-audio";
import { voiceSilentAudioStep } from "./steps/silent-audio-steps";

export const SILENT_AUDIO_TOKEN = "silent-audio";

/** Voices each silent word and sentence in its own step, which retries a failed voice. */
export async function silentAudioWorkflow({ items }: { items: SilentAudio[] }): Promise<number> {
  "use workflow";

  const voiced = await Promise.allSettled(items.map((item) => voiceSilentAudioStep(item)));

  return voiced.filter((result) => result.status === "fulfilled").length;
}
