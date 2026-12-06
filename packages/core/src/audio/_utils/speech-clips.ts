import "server-only";
import { isOpenPhrase } from "@zoonk/ai/tasks/audio/find-clip-addition";
import { generateLanguageAudio } from "@zoonk/ai/tasks/audio/generate-language-audio";
import { type MediaAsset, prisma } from "@zoonk/db";
import { logError } from "@zoonk/utils/logger";
import { getPrivateAudioFolder } from "@zoonk/utils/user-blobs";
import { oweFollowUps } from "../../follow-ups/owe-follow-ups";
import { createOrFindByIdentity, toProvenanceData } from "../../library/_utils/library-rows";
import { type SpeechClip } from "../speech-clip-contract";
import { uploadAudio } from "../upload-audio";

export type SpeechClipAnalytics = Omit<
  NonNullable<Parameters<typeof generateLanguageAudio>[0]["analytics"]>,
  "contentScope"
>;

export const AUDIO_MIME_TYPE = "audio/mpeg";

/** A clip whose check failed this many times owes none, since another try would only pay again. */
const CHECK_FAILURES = 3;

export const owesClipCheck = {
  checkFailures: { lt: CHECK_FAILURES },
  checkOwedAt: { not: null },
  kind: "audio",
} as const;

const voicing = new Map<string, Promise<MediaAsset | null>>();

export function findSpeechClip(reuseKey: string): Promise<MediaAsset | null> {
  return prisma.mediaAsset.findUnique({ where: { reuseKey } });
}

export function toSpeechClip(asset: MediaAsset): SpeechClip {
  return {
    checking: asset.checkOwedAt !== null && asset.checkFailures < CHECK_FAILURES,
    durationMs: asset.durationMs,
    id: asset.id,
    language: asset.language ?? "",
    url: asset.url,
  };
}

export function getUploadTarget({
  language,
  ownerId,
}: {
  language: string;
  ownerId: string | null;
}) {
  return ownerId
    ? { access: "private" as const, fileName: `${getPrivateAudioFolder(ownerId)}${language}` }
    : { access: "public" as const, fileName: `library/audio/${language}` };
}

/**
 * With `waitingLearnerId`, a learner is waiting on the clip, so it's voiced without its ending
 * check, which can take seconds. An open phrase's clip is stored owing that check, which voices it
 * again if it says more than its text, and the follow-up starts it now. The learner who asked first
 * may hear the addition once.
 */
async function voiceClip({
  analytics,
  language,
  ownerId,
  reuseKey,
  text,
  waitingLearnerId,
}: {
  language: string;
  ownerId: string | null;
  reuseKey: string;
  text: string;
  analytics?: SpeechClipAnalytics;
  waitingLearnerId?: string;
}): Promise<MediaAsset | null> {
  const stored = await findSpeechClip(reuseKey);

  if (stored) {
    return stored;
  }

  const { data: voiced, error } = await generateLanguageAudio({
    analytics: { ...analytics, contentScope: ownerId ? "personal" : "shared" },
    checkEnding: !waitingLearnerId,
    language,
    text,
  });

  if (error) {
    logError("Error voicing a speech clip:", error.name, error.message);
    return null;
  }

  const target = getUploadTarget({ language, ownerId });

  const upload = await uploadAudio({
    access: target.access,
    audio: voiced.audio,
    fileName: `${target.fileName}.${voiced.format}`,
  });

  if (upload.error) {
    return null;
  }

  const owedTo = waitingLearnerId && isOpenPhrase(text) ? waitingLearnerId : null;

  const { row } = await createOrFindByIdentity({
    create: () =>
      prisma.$transaction(async (tx) => {
        const clip = await tx.mediaAsset.create({
          data: {
            checkOwedAt: owedTo ? new Date() : null,
            durationMs: voiced.durationMs,
            kind: "audio",
            language,
            mimeType: AUDIO_MIME_TYPE,
            ownerId,
            prompt: text,
            reuseKey,
            url: upload.data,
            visibility: ownerId ? "private" : "public",
            ...toProvenanceData(voiced.provenance),
          },
        });

        if (owedTo) {
          await oweFollowUps({
            db: tx,
            followUps: [{ input: { assetId: clip.id }, kind: "checkSpeechClip" }],
            userId: owedTo,
          });
        }

        return clip;
      }),
    findExisting: () => findSpeechClip(reuseKey),
  });

  return row;
}

export function voiceSpeechClip(
  input: Parameters<typeof voiceClip>[0],
): Promise<MediaAsset | null> {
  const pending = voicing.get(input.reuseKey);

  if (pending) {
    return pending;
  }

  const started = voiceClip(input).finally(() => voicing.delete(input.reuseKey));
  voicing.set(input.reuseKey, started);
  return started;
}

export function getPendingSpeechClip(reuseKey: string): Promise<MediaAsset | null> | undefined {
  return voicing.get(reuseKey);
}
