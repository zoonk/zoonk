import { type SilentRow } from "@zoonk/core/library/language/silent-audio";
import { type ContentAnalytics } from "../_shared/content-analytics";
import { voiceClip } from "../audio/voice-clip";
import { recordUnvoiceableAudioStep, saveSilentAudioStep } from "./steps/silent-audio-steps";

/**
 * Voices a silent word or sentence and saves its clip while the row is still silent. A row whose
 * every voicing was unusable counts a failure, so automatic voicing stops paying for it after a few
 * runs. Throws when the voicing couldn't finish, which leaves the row for the next try.
 */
export async function voiceSilentAudio({
  analytics,
  row,
}: {
  analytics?: ContentAnalytics;
  row: SilentRow;
}): Promise<"unvoiceable" | "voiced"> {
  const voiced = await voiceClip({
    ...(analytics ? { analytics } : {}),
    destination: { kind: "library", orgSlug: row.orgSlug },
    language: row.language,
    text: row.text,
  });

  if (voiced.status === "unvoiceable") {
    await recordUnvoiceableAudioStep(row);
    return "unvoiceable";
  }

  await saveSilentAudioStep({ candidate: voiced.candidate, row });
  return "voiced";
}
