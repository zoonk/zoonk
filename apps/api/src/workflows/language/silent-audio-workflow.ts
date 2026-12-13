import { type SilentAudio } from "@zoonk/core/library/language/silent-audio";
import { settle } from "../_shared/workflow-report";
import { voiceSilentAudio } from "./voice-silent-audio";

export const SILENT_AUDIO_TOKEN = "silent-audio";

/**
 * Voices each silent word and sentence on its own, so one that fails never holds the others back.
 * A row a lesson voiced, or every voice failed, since the sweep listed it is skipped.
 */
export async function silentAudioWorkflow({ items }: { items: SilentAudio[] }): Promise<number> {
  "use workflow";

  const voiced = await settle(
    "silentAudio",
    items.map((item) => voiceSilentAudio({ item })),
  );

  return voiced.filter((result) => result.status === "fulfilled" && result.value === "voiced")
    .length;
}
