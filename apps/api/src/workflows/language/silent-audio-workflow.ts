import { type SilentAudio } from "@zoonk/core/library/language/silent-audio";
import { findSilentAudioStep } from "./steps/silent-audio-steps";
import { voiceSilentAudio } from "./voice-silent-audio";

export const SILENT_AUDIO_TOKEN = "silent-audio";

/**
 * Voices each silent word and sentence on its own, so one that fails never holds the others back.
 * Each row is read again first: a lesson may have voiced it, or every voice failed it, since the
 * sweep listed it.
 */
async function voiceIfSilent(item: SilentAudio): Promise<"skipped" | "unvoiceable" | "voiced"> {
  const row = await findSilentAudioStep(item);
  return row ? voiceSilentAudio({ row }) : "skipped";
}

export async function silentAudioWorkflow({ items }: { items: SilentAudio[] }): Promise<number> {
  "use workflow";

  const voiced = await Promise.allSettled(items.map((item) => voiceIfSilent(item)));

  return voiced.filter((result) => result.status === "fulfilled" && result.value === "voiced")
    .length;
}
