import "server-only";
import { db, matching, tables } from "@zoonk/db";
import { logInfo } from "@zoonk/utils/logger";
import { deleteStoredFile } from "../files/delete-stored-file";
import { readStoredFile } from "../files/read-stored-file";
import { toProvenanceData } from "../library/_utils/library-rows";
import {
  type ClipAnalytics,
  type ClipCandidate,
  STRICT_CHECK_TIER,
  hearEndingStrictly,
} from "./voice-clip";

/** A stored clip that said more than its text, with what voicing it again needs. */
export type AddedSpeechClip = {
  language: string;
  model: string;
  ownerId: string | null;
  text: string;
  url: string;
};

export type SpeechClipEnding =
  | { clip: AddedSpeechClip; status: "added" }
  | { status: "clean" | "missing" };

/**
 * Internal workflow bridge: hears the stored clip. One that passes owes no check anymore. Throws
 * when the clip can't be read or heard, so its step retries.
 */
export async function checkSpeechClipEnding({
  analytics,
  assetId,
}: {
  analytics: ClipAnalytics;
  assetId: string;
}): Promise<SpeechClipEnding> {
  const clip = await db.query.mediaAssets.findFirst({
    columns: { language: true, model: true, ownerId: true, prompt: true, url: true },
    where: { id: assetId, kind: "audio" },
  });

  if (!clip?.language || !clip.prompt) {
    return { status: "missing" };
  }

  const file = await readStoredFile({ url: clip.url });

  const ending = await hearEndingStrictly({
    analytics: { ...analytics, contentScope: clip.ownerId ? "personal" : "shared" },
    audio: file.data,
    language: clip.language,
    serviceTier: STRICT_CHECK_TIER,
    text: clip.prompt,
  });

  if (ending !== "clean") {
    return {
      clip: {
        language: clip.language,
        model: clip.model,
        ownerId: clip.ownerId,
        text: clip.prompt,
        url: clip.url,
      },
      status: "added",
    };
  }

  await db
    .update(tables.mediaAssets)
    .set({ checkOwedAt: null })
    .where(matching.mediaAssets({ id: assetId, url: clip.url }));

  return { status: "clean" };
}

/**
 * Internal workflow bridge: shows a voicing that passed its check. False when the clip was deleted
 * or replaced since it was checked, which keeps what it has, and the voicing is deleted. A replay
 * of a replacement that already went through finds its own voicing shown and keeps it.
 */
export async function replaceSpeechClip({
  assetId,
  candidate,
  replacing,
}: {
  assetId: string;
  candidate: ClipCandidate;
  replacing: string;
}): Promise<boolean> {
  const count =
    (
      await db
        .update(tables.mediaAssets)
        .set({
          checkOwedAt: null,
          durationMs: candidate.durationMs,
          url: candidate.url,
          ...toProvenanceData(candidate.provenance),
        })
        .where(matching.mediaAssets({ id: assetId, url: replacing }))
    ).rowCount ?? 0;

  if (count > 0) {
    return true;
  }

  const shown = await db.$count(
    tables.mediaAssets,
    matching.mediaAssets({ id: assetId, url: candidate.url }),
  );

  if (shown > 0) {
    return true;
  }

  await deleteStoredFile({ url: candidate.url });
  return false;
}

/**
 * Internal workflow bridge: every other voicing added to the clip too, or none could voice it, so
 * it stays as it is and owes no more checks: another try would voice it the same way.
 */
export async function keepSpeechClip({
  assetId,
  url,
}: {
  assetId: string;
  url: string;
}): Promise<void> {
  logInfo("[audio] Clip kept after no new voicing said only its text", { assetId });

  await db
    .update(tables.mediaAssets)
    .set({ checkOwedAt: null })
    .where(matching.mediaAssets({ id: assetId, url }));
}
