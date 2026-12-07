import { type SilentRow } from "@zoonk/core/library/language/silent-audio";
import { voiceSilentAudio } from "./voice-silent-audio";

export const SILENT_AUDIO_TOKEN = "silent-audio";

/** Voices each silent word and sentence on its own, so one that fails never holds the others back. */
export async function silentAudioWorkflow({ items }: { items: SilentRow[] }): Promise<number> {
  "use workflow";

  const voiced = await Promise.allSettled(items.map((row) => voiceSilentAudio({ row })));

  return voiced.filter((result) => result.status === "fulfilled" && result.value === "voiced")
    .length;
}
