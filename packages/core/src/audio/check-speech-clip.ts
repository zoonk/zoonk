import "server-only";
import { chooseServiceTier } from "@zoonk/ai/provider-options";
import { checkClipEnding } from "@zoonk/ai/tasks/audio/check-clip-ending";
import { generateLanguageAudio } from "@zoonk/ai/tasks/audio/generate-language-audio";
import { prisma } from "@zoonk/db";
import { readStoredFile } from "../files/read-stored-file";
import { type LibraryProvenance, toProvenanceData } from "../library/_utils/library-rows";
import { AUDIO_MIME_TYPE, type SpeechClipAnalytics, getUploadTarget } from "./_utils/speech-clips";
import { uploadAudio } from "./upload-audio";

/** Other learners can ask for the clip any time, so its check doesn't queue behind flex work. */
const CHECK_TIER = chooseServiceTier({ wait: "soon" });

export type SpeechClipEnding = "added" | "clean" | "missing";

export type RevoicedSpeechClip = {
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
 * Internal workflow bridge for a clip voiced while a learner waited. Throws when the clip can't be
 * read or heard, so its step retries.
 */
export async function checkSpeechClipEnding({
  analytics,
  assetId,
}: {
  analytics?: SpeechClipAnalytics;
  assetId: string;
}): Promise<SpeechClipEnding> {
  const clip = await findClip(assetId);

  if (!clip?.language || !clip.prompt) {
    return "missing";
  }

  const file = await readStoredFile({ url: clip.url });

  const { data } = await checkClipEnding({
    analytics: { ...analytics, contentScope: getContentScope(clip) },
    audio: file.data,
    language: clip.language,
    mediaType: AUDIO_MIME_TYPE,
    serviceTier: CHECK_TIER,
    text: clip.prompt,
  });

  return data.added === "none" ? "clean" : "added";
}

/**
 * Internal workflow bridge: voices a clip that said more than its text again, with another model
 * and its ending checked, and stores the new file without showing it yet. Null when the clip is
 * gone; throws when no model could voice it, so its step retries.
 */
export async function revoiceSpeechClip({
  analytics,
  assetId,
}: {
  analytics?: SpeechClipAnalytics;
  assetId: string;
}): Promise<RevoicedSpeechClip | null> {
  const clip = await findClip(assetId);

  if (!clip?.language || !clip.prompt) {
    return null;
  }

  const { data: voiced, error } = await generateLanguageAudio({
    analytics: { ...analytics, contentScope: getContentScope(clip) },
    insteadOf: clip.model,
    language: clip.language,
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

/** Internal workflow bridge: a clip someone replaced since it was checked keeps their version. */
export async function replaceSpeechClip({
  assetId,
  revoiced,
}: {
  assetId: string;
  revoiced: RevoicedSpeechClip;
}): Promise<void> {
  await prisma.mediaAsset.updateMany({
    data: {
      durationMs: revoiced.durationMs,
      url: revoiced.url,
      ...toProvenanceData(revoiced.provenance),
    },
    where: { id: assetId, url: revoiced.replacing },
  });
}
