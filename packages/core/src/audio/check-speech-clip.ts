import "server-only";
import { chooseServiceTier } from "@zoonk/ai/provider-options";
import { checkClipEnding } from "@zoonk/ai/tasks/audio/check-clip-ending";
import { generateLanguageAudio } from "@zoonk/ai/tasks/audio/generate-language-audio";
import { prisma } from "@zoonk/db";
import { logInfo } from "@zoonk/utils/logger";
import { deleteStoredFile } from "../files/delete-stored-file";
import { readStoredFile } from "../files/read-stored-file";
import { type LibraryProvenance, toProvenanceData } from "../library/_utils/library-rows";
import {
  AUDIO_MIME_TYPE,
  type SpeechClipAnalytics,
  getUploadTarget,
  owesClipCheck,
} from "./_utils/speech-clips";
import { uploadAudio } from "./upload-audio";

/** Other learners can ask for the clip any time, so its check doesn't queue behind flex work. */
const CHECK_TIER = chooseServiceTier({ wait: "soon" });

const OWED_CLIPS_PER_SWEEP = 100;

export type SpeechClipEnding = "added" | "clean" | "missing";

/** A new voicing of a clip, stored but not yet shown. */
export type SpeechClipCandidate = {
  durationMs: number;
  provenance: LibraryProvenance;
  replacing: string;
  url: string;
};

function findClip(assetId: string) {
  return prisma.mediaAsset.findFirst({
    select: { language: true, model: true, ownerId: true, prompt: true, url: true },
    where: { id: assetId, kind: "audio" },
  });
}

type StoredClip = NonNullable<Awaited<ReturnType<typeof findClip>>>;

function getContentScope(clip: StoredClip) {
  return clip.ownerId ? "personal" : "shared";
}

/**
 * Internal workflow bridge: hears the stored clip, or a `candidate` to replace it. A stored clip
 * that passes owes no check anymore. Throws when the clip can't be read or heard, so its step
 * retries.
 */
export async function checkSpeechClipEnding({
  analytics,
  assetId,
  candidate,
}: {
  analytics?: SpeechClipAnalytics;
  assetId: string;
  candidate?: SpeechClipCandidate;
}): Promise<SpeechClipEnding> {
  const clip = await findClip(assetId);

  if (!clip?.language || !clip.prompt) {
    return "missing";
  }

  const file = await readStoredFile({ url: candidate?.url ?? clip.url });

  const { data } = await checkClipEnding({
    analytics: { ...analytics, contentScope: getContentScope(clip) },
    audio: file.data,
    language: clip.language,
    mediaType: AUDIO_MIME_TYPE,
    serviceTier: CHECK_TIER,
    text: clip.prompt,
  });

  if (data.added !== "none") {
    return "added";
  }

  if (!candidate) {
    await prisma.mediaAsset.updateMany({
      data: { checkOwedAt: null },
      where: { id: assetId, url: clip.url },
    });
  }

  return "clean";
}

/**
 * Internal workflow bridge: voices a clip that said more than its text again, skipping the model
 * that voiced it and `skipModels`, and stores it unshown for its own check. Null when the clip is
 * gone; throws when no model could voice it, so its step retries.
 */
export async function voiceSpeechClipAgain({
  analytics,
  assetId,
  skipModels,
}: {
  analytics?: SpeechClipAnalytics;
  assetId: string;
  skipModels: string[];
}): Promise<SpeechClipCandidate | null> {
  const clip = await findClip(assetId);

  if (!clip?.language || !clip.prompt) {
    return null;
  }

  const { data: voiced, error } = await generateLanguageAudio({
    analytics: { ...analytics, contentScope: getContentScope(clip) },
    checkEnding: false,
    language: clip.language,
    skipModels: [clip.model, ...skipModels],
    text: clip.prompt,
  });

  if (error) {
    throw error;
  }

  const target = getUploadTarget({ language: clip.language, ownerId: clip.ownerId });

  const upload = await uploadAudio({
    access: target.access,
    audio: voiced.audio,
    fileName: `${target.fileName}.${voiced.format}`,
  });

  if (upload.error) {
    throw upload.error;
  }

  return {
    durationMs: voiced.durationMs,
    provenance: toProvenanceData(voiced.provenance),
    replacing: clip.url,
    url: upload.data,
  };
}

/**
 * Internal workflow bridge: shows a candidate that passed its check. A clip deleted or replaced
 * since it was checked keeps what it has, and the candidate is deleted, so no voicing outlives its
 * clip (a private one included, after its owner's account is gone).
 */
export async function replaceSpeechClip({
  assetId,
  candidate,
}: {
  assetId: string;
  candidate: SpeechClipCandidate;
}): Promise<void> {
  const { count } = await prisma.mediaAsset.updateMany({
    data: {
      checkOwedAt: null,
      durationMs: candidate.durationMs,
      url: candidate.url,
      ...toProvenanceData(candidate.provenance),
    },
    where: { id: assetId, url: candidate.replacing },
  });

  if (count === 0) {
    await discardSpeechClipCandidate({ candidate });
  }
}

/** Internal workflow bridge for a candidate that failed its check or lost its clip. */
export async function discardSpeechClipCandidate({
  candidate,
}: {
  candidate: SpeechClipCandidate;
}): Promise<void> {
  const shown = await prisma.mediaAsset.count({ where: { url: candidate.url } });

  if (shown === 0) {
    await deleteStoredFile({ url: candidate.url });
  }
}

/**
 * Internal workflow bridge: every other voicing added to the clip too, so it stays as it is and
 * owes no more checks: another try would voice it the same way.
 */
export async function keepSpeechClip(assetId: string): Promise<void> {
  logInfo("[audio] Clip kept after every new voicing also said more than its text", { assetId });
  await prisma.mediaAsset.updateMany({ data: { checkOwedAt: null }, where: { id: assetId } });
}

/** Internal workflow bridge: null when the clip owes no check. */
export function findOwedSpeechClipCheck(
  assetId: string,
): Promise<{ checkFailures: number } | null> {
  return prisma.mediaAsset.findFirst({
    select: { checkFailures: true },
    where: { ...owesClipCheck, id: assetId },
  });
}

/**
 * Internal workflow bridge: a check that failed after its retries. It moves the count on from the
 * one its check read, so a retry of this write counts the failure once.
 */
export async function recordFailedSpeechClipCheck({
  assetId,
  checkFailures,
}: {
  assetId: string;
  checkFailures: number;
}): Promise<void> {
  await prisma.mediaAsset.updateMany({
    data: { checkFailures: checkFailures + 1 },
    where: { checkFailures, id: assetId },
  });
}

/** Internal bridge for the daily sweep, for checks whose start failed. */
export async function listOwedSpeechClipChecks(): Promise<string[]> {
  const clips = await prisma.mediaAsset.findMany({
    orderBy: { checkOwedAt: "asc" },
    select: { id: true },
    take: OWED_CLIPS_PER_SWEEP,
    where: owesClipCheck,
  });

  return clips.map((clip) => clip.id);
}
