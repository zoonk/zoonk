import { type SilentAudio } from "@zoonk/core/library/language/silent-audio";
import { type ContentAnalytics } from "../_shared/content-analytics";
import { claimRunToken } from "../_shared/run-token";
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
 * a row at a time: a run that finds another voicing it leaves it to that run, and a run that takes
 * it reads the row again, so a shared word two lessons need is paid for once. A row whose every
 * voicing was unusable counts a failure, so automatic voicing stops paying for it after a few runs.
 * Throws when the voicing couldn't finish, which leaves the row for the next try.
 */
export async function voiceSilentAudio({
  analytics,
  item,
}: {
  analytics?: ContentAnalytics;
  item: SilentAudio;
}): Promise<"skipped" | "unvoiceable" | "voiced"> {
  using turn = await claimRunToken(getVoicingToken(item));

  if (turn.conflict) {
    return "skipped";
  }

  const row = await findSilentAudioStep({ id: item.id, kind: item.kind });

  if (!row) {
    return "skipped";
  }

  const voiced = await voiceClip({
    ...(analytics ? { analytics } : {}),
    destination: { kind: "library", orgSlug: row.orgSlug },
    language: row.language,
    ...(row.reading ? { reading: row.reading } : {}),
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
  // oxlint-disable-next-line zoonk/no-silent-catch -- A row that fails stays silent, and the daily sweep's run voices it again and reports what still fails.
  await Promise.allSettled(
    items.map((item) => voiceSilentAudio({ ...(analytics ? { analytics } : {}), item })),
  );
}
