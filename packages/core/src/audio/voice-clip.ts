import "server-only";
import { chooseServiceTier } from "@zoonk/ai/provider-options";
import { checkClipEnding } from "@zoonk/ai/tasks/audio/check-clip-ending";
import { type ClipReadingCheck, checkClipReading } from "@zoonk/ai/tasks/audio/check-clip-reading";
import { type ClipVoicingPlan, type LookAlike } from "@zoonk/ai/tasks/audio/clip-voicing-plan";
import { type SpeechProvenance } from "@zoonk/ai/tasks/audio/generate-language-audio";
import { type ClipEnding, hearClipEnding } from "@zoonk/ai/tasks/audio/hear-clip-ending";
import { hearClipReading } from "@zoonk/ai/tasks/audio/hear-clip-reading";
import { type ClipReading } from "@zoonk/ai/tasks/audio/judge-clip";
import { type WordReading } from "@zoonk/ai/tasks/audio/language-audio-prompt";
import { matchClipReading } from "@zoonk/ai/tasks/audio/match-clip-reading";
import { planClipVoicing } from "@zoonk/ai/tasks/audio/plan-clip-voicing";
import { type SpeechModelName } from "@zoonk/ai/tasks/audio/speech-models";
import {
  type LanguageAudioUsage,
  voiceClipWithModel,
} from "@zoonk/ai/tasks/audio/voice-clip-with-model";
import { transcribeSpeech } from "@zoonk/ai/tasks/language/transcribe-speech";
import { safeAsync } from "@zoonk/utils/error";
import { logWarning } from "@zoonk/utils/logger";
import { toSlug } from "@zoonk/utils/string";
import { deleteStoredFile } from "../files/delete-stored-file";
import { readStoredFile } from "../files/read-stored-file";
import { type ContentAnalytics } from "../library/generation/content-analytics";
import { getPrivateReaderId } from "../library/private-to";
import { AUDIO_MIME_TYPE, uploadSpeechClip } from "./_utils/speech-clips";
import { uploadAudio } from "./upload-audio";

/**
 * Where a clip is stored: a word, sentence, alphabet card or staff fix under its organization, or a
 * speech clip, private to its owner or its team when it has one.
 */
export type ClipDestination =
  | { kind: "library"; orgSlug: string }
  | { kind: "speechClip"; ownerId: string | null; teamId?: string | null };

/** Every voicing a workflow pays for carries its run, so its cost reads back to that run. */
export type ClipAnalytics = ContentAnalytics & { traceId: string };

/** Other learners can ask for a clip any time, so a check before it's shown doesn't queue behind flex work. */
export const STRICT_CHECK_TIER = chooseServiceTier({ wait: "soon" });

/** A voicing stored but not yet shown: its file is deleted unless a caller saves it. */
export type ClipCandidate = { durationMs: number; provenance: SpeechProvenance; url: string };

function getClipReaderId({
  ownerId,
  teamId = null,
}: Extract<ClipDestination, { kind: "speechClip" }>): string | null {
  return getPrivateReaderId({ ownerId, teamId });
}

type ClipText = {
  reading?: WordReading;
  destination: ClipDestination;
  language: string;
  text: string;
};

function toContext({
  analytics,
  destination,
}: { analytics: ClipAnalytics } & Pick<ClipText, "destination">) {
  const personal = destination.kind === "speechClip" && getClipReaderId(destination) !== null;
  return { ...analytics, contentScope: personal ? ("personal" as const) : ("shared" as const) };
}

/** Internal workflow bridge: at most one paid call, a single word's IPA. */
export function planClip({
  analytics,
  destination,
  language,
  reading,
  skipModels,
  text,
  usage,
}: ClipText & {
  analytics: ClipAnalytics;
  skipModels?: readonly string[];
  usage?: LanguageAudioUsage;
}): Promise<ClipVoicingPlan> {
  return planClipVoicing({
    analytics: toContext({ analytics, destination }),
    language,
    reading,
    ...(skipModels ? { skipModels } : {}),
    text,
    ...(usage ? { usage } : {}),
  });
}

async function uploadClip({
  audio,
  destination,
  format,
  language,
  text,
}: ClipText & { audio: Uint8Array; format: string }): Promise<string> {
  const upload =
    destination.kind === "library"
      ? await uploadAudio({
          audio,
          fileName: `audio/${destination.orgSlug}/${toSlug(text)}.${format}`,
        })
      : await uploadSpeechClip({ audio, format, language, readerId: getClipReaderId(destination) });

  if (upload.error) {
    throw upload.error;
  }

  return upload.data;
}

/**
 * Internal workflow bridge: one paid call, one model reading the text once, stored so the checks
 * can hear it. A voice that failed or whose audio was unusable comes back as a value, so the
 * workflow moves to the next model; a failed upload throws, so the step retries.
 */
export async function voiceClipCandidate({
  analytics,
  lookAlike,
  model,
  readingClearly,
  requestedModel,
  usage,
  ...clip
}: ClipText & {
  analytics: ClipAnalytics;
  lookAlike: LookAlike | null;
  model: SpeechModelName;
  readingClearly?: boolean;
  requestedModel: SpeechModelName;
  usage?: LanguageAudioUsage;
}): Promise<
  | { candidate: ClipCandidate; status: "voiced" }
  | { reason: string; status: "rejected" | "unavailable" }
> {
  const voicing = await voiceClipWithModel({
    analytics: toContext({ analytics, destination: clip.destination }),
    language: clip.language,
    lookAlike,
    model,
    reading: clip.reading,
    readingClearly,
    requestedModel,
    text: clip.text,
    ...(usage ? { usage } : {}),
  });

  if (voicing.status !== "voiced") {
    return voicing;
  }

  const { audio, durationMs, format, provenance } = voicing.clip;
  const url = await uploadClip({ ...clip, audio, format });
  const { generatedAt, model: voicedBy, promptVersion, runId } = provenance;

  return {
    candidate: {
      durationMs,
      provenance: { generatedAt, model: voicedBy, promptVersion, runId },
      url,
    },
    status: "voiced",
  };
}

/**
 * Hears a clip a learner may already be playing, whose replacement is shown only once it's heard:
 * throws when the check can't answer, so its step retries.
 */
export async function hearEndingStrictly(
  input: Omit<Parameters<typeof checkClipEnding>[0], "mediaType">,
): Promise<ClipEnding> {
  const { data } = await checkClipEnding({ ...input, mediaType: AUDIO_MIME_TYPE });
  return data.added === "none" ? "clean" : data.added;
}

/**
 * Internal workflow bridge: one paid call. The stored file is read before the check, so a storage
 * failure retries the step instead of passing a clip nobody heard. `strict` for a replacement that
 * must be heard before it's shown; otherwise a check that can't answer keeps the clip.
 */
export async function hearCandidateEnding({
  analytics,
  strict = false,
  url,
  ...clip
}: ClipText & { analytics: ClipAnalytics; strict?: boolean; url: string }): Promise<ClipEnding> {
  const { data: audio } = await readStoredFile({ url });
  const context = toContext({ analytics, destination: clip.destination });
  const input = { analytics: context, audio, language: clip.language, text: clip.text };

  return strict
    ? hearEndingStrictly({ ...input, serviceTier: STRICT_CHECK_TIER })
    : hearClipEnding(input);
}

/** Internal workflow bridge: one paid call, one listen for a word English spells the same. */
export async function hearCandidateReading({
  analytics,
  lookAlike,
  url,
  ...clip
}: Omit<ClipText, "reading"> & {
  analytics: ClipAnalytics;
  lookAlike: LookAlike;
  url: string;
}): Promise<ClipReading> {
  const { data: audio } = await readStoredFile({ url });

  return hearClipReading({
    analytics: toContext({ analytics, destination: clip.destination }),
    audio,
    language: clip.language,
    lookAlike,
    text: clip.text,
  });
}

/**
 * Internal workflow bridge: one paid call, what a listener who isn't told the wanted reading hears.
 * Told it, Gemini heard the other stress in 16 of 24 listens to right "overhead" clips, which left
 * the word silent; untold, in 2 of 24 (26 Dec 2026).
 */
export async function hearCandidateSounds({
  analytics,
  url,
  ...clip
}: Omit<ClipText, "reading"> & {
  analytics: ClipAnalytics;
  url: string;
}): Promise<ClipReadingCheck> {
  const { data: audio } = await readStoredFile({ url });

  const { data } = await checkClipReading({
    analytics: toContext({ analytics, destination: clip.destination }),
    audio,
    language: clip.language,
    mediaType: AUDIO_MIME_TYPE,
    text: clip.text,
  });

  return data;
}

const toBareWords = (text: string) =>
  text
    .normalize("NFKC")
    .toLowerCase()
    .replaceAll(/[^\p{L}\p{M}\p{N}]/gu, "");

/**
 * Internal workflow bridge: one paid call, whether a transcriber that isn't told the text writes down exactly it.
 * On 144 clips of lines for children who don't read yet, in ten languages, 129 came back so (27 Dec 2026), at a
 * third of what `hearCandidateSounds` costs. False settles nothing: it writes こども as 子供, spells "ma" its own
 * way and may not have answered.
 */
export async function isCandidateTranscribed({
  analytics,
  url,
  ...clip
}: Omit<ClipText, "reading"> & { analytics: ClipAnalytics; url: string }): Promise<boolean> {
  const { data: audio } = await readStoredFile({ url });

  const { data, error } = await safeAsync(() =>
    transcribeSpeech({
      analytics: toContext({ analytics, destination: clip.destination }),
      audio,
      language: clip.language,
    }),
  );

  if (error) {
    logWarning("Transcribing a clip failed; a closer listen decides:", error.name);
    return false;
  }

  return toBareWords(data.data.text) === toBareWords(clip.text);
}

/** Internal workflow bridge: one paid call, whether what was heard is the reading the word needs. */
export async function matchCandidateReading({
  analytics,
  destination,
  heard,
  language,
  reading,
  text,
}: ClipText & {
  analytics: ClipAnalytics;
  heard: string;
  reading: WordReading;
}): Promise<ClipReading> {
  const { data } = await matchClipReading({
    analytics: toContext({ analytics, destination }),
    heard,
    language,
    reading,
    text,
  });

  return data.matches ? "native" : "nonNative";
}

/** Internal workflow bridge: deletes voicings no caller saved. */
export async function discardClipCandidates({ urls }: { urls: readonly string[] }): Promise<void> {
  await Promise.all(urls.map((url) => deleteStoredFile({ url })));
}
