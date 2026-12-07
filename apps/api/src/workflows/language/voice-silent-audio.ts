import { type SilentAudio } from "@zoonk/core/library/language/silent-audio";
import { type ContentAnalytics } from "../_shared/content-analytics";
import { acquireRunToken } from "../_shared/run-token";
import { voiceClip } from "../audio/voice-clip";
import {
  findSilentAudioStep,
  recordUnvoiceableAudioStep,
  saveSilentAudioStep,
} from "./steps/silent-audio-steps";

function getVoicingToken({ id, kind }: SilentAudio): string {
  return `voice-silent-audio:${kind}:${id}`;
}

/**
 * Voices a silent word or sentence and saves its clip while the row is still silent. One run voices
 * a row at a time: a shared word two lessons need waits for the first run, then is read again, so
 * it's paid for once. A run still voicing it after the longest wait leaves it to the sweep. A row whose every voicing was unusable counts a failure, so automatic voicing
 * stops paying for it after a few runs. Throws when the voicing couldn't finish, which leaves the
 * row for the next try.
 */
export async function voiceSilentAudio({
  analytics,
  item,
}: {
  analytics?: ContentAnalytics;
  item: SilentAudio;
}): Promise<"skipped" | "unvoiceable" | "voiced"> {
  using turn = await acquireRunToken(getVoicingToken(item));
  const row = await findSilentAudioStep({ id: item.id, kind: item.kind });

  if (!row || turn.conflict) {
    return "skipped";
  }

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

/** Voices each row on its own, so one that fails stays silent for the sweep and holds none back. */
export async function voiceSilentRows({
  analytics,
  items,
}: {
  analytics?: ContentAnalytics;
  items: readonly SilentAudio[];
}): Promise<void> {
  await Promise.allSettled(
    items.map((item) => voiceSilentAudio({ ...(analytics ? { analytics } : {}), item })),
  );
}
