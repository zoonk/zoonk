import "server-only";
import { getCurrentHold } from "@zoonk/ai/provenance/hold";
import { isOpenPhrase } from "@zoonk/ai/tasks/audio/clip-voicing-plan";
import { generateLanguageAudio } from "@zoonk/ai/tasks/audio/generate-language-audio";
import { type WordReading } from "@zoonk/ai/tasks/audio/language-audio-prompt";
import { type MediaAsset, db, foundRow, tables } from "@zoonk/db";
import { type SafeReturn, withoutPayload } from "@zoonk/utils/error";
import { getPrivateAudioFolder } from "@zoonk/utils/user-blobs";
import { type RefusedUsage } from "../../entitlements/contract";
import { runMetered } from "../../entitlements/run-metered";
import { deleteStoredFile } from "../../files/delete-stored-file";
import { oweFollowUps } from "../../follow-ups/owe-follow-ups";
import { createOrFindByIdentity, toProvenanceData } from "../../library/_utils/library-rows";
import { CHECK_FAILURES } from "../../library/media/media-checks";
import { toPrivateColumns } from "../../library/private-to";
import { type SpeechClip } from "../speech-clip-contract";
import { uploadAudio } from "../upload-audio";
import { type ClipCandidate } from "../voice-clip";

type SpeechClipAnalytics = Omit<
  NonNullable<Parameters<typeof generateLanguageAudio>[0]["analytics"]>,
  "contentScope"
>;

export const AUDIO_MIME_TYPE = "audio/mpeg";

type Voicing = SafeReturn<MediaAsset> | RefusedUsage | { status: "unauthorized" };
const voicing = new Map<string, Promise<Voicing>>();

export function findSpeechClip(reuseKey: string): Promise<MediaAsset | null> {
  return db.query.mediaAssets.findFirst({ where: { reuseKey } }).then((row) => row ?? null);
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

export function uploadSpeechClip({
  audio,
  format,
  language,
  readerId,
}: {
  audio: Uint8Array;
  format: string;
  language: string;
  /** Who alone may hear it. Null when everyone shares it. */
  readerId: string | null;
}) {
  const folder = readerId ? getPrivateAudioFolder(readerId) : "library/audio/";

  return uploadAudio({
    access: readerId ? "private" : "public",
    audio,
    fileName: `${folder}${language}.${format}`,
  });
}

/**
 * Saves a voicing under its key; a clip another request saved first wins, and this voicing's file
 * is deleted. `owedTo` names the learner whose request owes the clip its ending check, and `holdId`
 * the company money that pays for it.
 */
export async function storeSpeechClip({
  candidate,
  holdId,
  language,
  owedTo = null,
  ownerId,
  reuseKey,
  teamId = null,
  text,
}: {
  candidate: ClipCandidate;
  holdId?: string;
  language: string;
  owedTo?: string | null;
  ownerId: string | null;
  reuseKey: string;
  teamId?: string | null;
  text: string;
}): Promise<MediaAsset> {
  const { row } = await createOrFindByIdentity({
    create: () =>
      db.transaction(async (tx) => {
        const clip = foundRow(
          await tx
            .insert(tables.mediaAssets)
            .values({
              checkOwedAt: owedTo ? new Date() : null,
              durationMs: candidate.durationMs,
              kind: "audio",
              language,
              mimeType: AUDIO_MIME_TYPE,
              prompt: text,
              reuseKey,
              url: candidate.url,
              ...toPrivateColumns({ ownerId, teamId }),
              ...toProvenanceData(candidate.provenance),
            })
            .returning(),
        );

        if (owedTo) {
          await oweFollowUps({
            db: tx,
            followUps: [
              { input: { assetId: clip.id, ...(holdId && { holdId }) }, kind: "checkSpeechClip" },
            ],
            userId: owedTo,
          });
        }

        return clip;
      }),
    findExisting: () => findSpeechClip(reuseKey),
  });

  if (row.url !== candidate.url) {
    await deleteStoredFile({ url: candidate.url });
  }

  return row;
}

/**
 * A learner is waiting on the clip, so it's voiced without its ending check, which can take
 * seconds. An open phrase's clip is stored owing that check, which voices it again if it says more
 * than its text, and the follow-up starts it now. The learner who asked first may hear the addition
 * once.
 */
async function voiceClip({
  analytics,
  language,
  ownerId,
  reading,
  reuseKey,
  text,
  waitingLearnerId,
}: {
  analytics: SpeechClipAnalytics;
  language: string;
  ownerId: string | null;
  reading?: WordReading;
  reuseKey: string;
  text: string;
  waitingLearnerId: string;
}): Promise<Voicing> {
  const stored = await findSpeechClip(reuseKey);

  if (stored) {
    return { data: stored, error: null };
  }

  const result = await runMetered({
    hasResult: (voice) => !voice.error,
    kind: "assist",
    run: async () => ({
      ...(await generateLanguageAudio({
        analytics: { ...analytics, contentScope: ownerId ? "personal" : "shared" },
        checkEnding: false,
        language,
        ...(reading ? { reading } : {}),
        text,
      })),
      holdId: getCurrentHold(),
    }),
    subject: { language },
  });

  if (result.status !== "ready") {
    return result;
  }

  const { data: voiced, error, holdId } = result.value;

  if (error) {
    return { data: null, error: withoutPayload(error) };
  }

  const upload = await uploadSpeechClip({
    audio: voiced.audio,
    format: voiced.format,
    language,
    readerId: ownerId,
  });

  if (upload.error) {
    return { data: null, error: upload.error };
  }

  const clip = await storeSpeechClip({
    candidate: { durationMs: voiced.durationMs, provenance: voiced.provenance, url: upload.data },
    holdId,
    language,
    // The check would voice it again from its text alone, which doesn't say the reading.
    owedTo: isOpenPhrase(text) && !reading ? waitingLearnerId : null,
    ownerId,
    reuseKey,
    text,
  });

  return { data: clip, error: null };
}

/** A failed voicing comes back with its error, its words taken out, for the caller to report. */
export function voiceSpeechClip(input: Parameters<typeof voiceClip>[0]): Promise<Voicing> {
  const { reuseKey } = input;
  const pending = voicing.get(reuseKey);

  // Share a clip, but make a learner waiting behind a refusal use their own allowance.
  const next = pending
    ? pending.then((result) => ("status" in result ? voiceClip(input) : result))
    : voiceClip(input);

  const started = next.finally(() => {
    if (voicing.get(reuseKey) === started) {
      voicing.delete(reuseKey);
    }
  });

  voicing.set(reuseKey, started);
  return started;
}
