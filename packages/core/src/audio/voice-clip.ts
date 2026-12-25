import "server-only";
import { chooseServiceTier } from "@zoonk/ai/provider-options";
import { checkClipEnding } from "@zoonk/ai/tasks/audio/check-clip-ending";
import { checkClipReading } from "@zoonk/ai/tasks/audio/check-clip-reading";
import { type SpeechProvenance } from "@zoonk/ai/tasks/audio/generate-language-audio";
import { type ClipEnding, hearClipEnding } from "@zoonk/ai/tasks/audio/hear-clip-ending";
import { hearClipReading } from "@zoonk/ai/tasks/audio/hear-clip-reading";
import { type ClipReading } from "@zoonk/ai/tasks/audio/judge-clip";
import { type WordReading } from "@zoonk/ai/tasks/audio/language-audio-prompt";
import {
  type ClipVoicingPlan,
  type LookAlike,
  planClipVoicing,
} from "@zoonk/ai/tasks/audio/plan-clip-voicing";
import { type SpeechModelName } from "@zoonk/ai/tasks/audio/speech-models";
import {
  type LanguageAudioUsage,
  voiceClipWithModel,
} from "@zoonk/ai/tasks/audio/voice-clip-with-model";
import { toSlug } from "@zoonk/utils/string";
import { deleteStoredFile } from "../files/delete-stored-file";
import { readStoredFile } from "../files/read-stored-file";
import { type ContentAnalytics } from "../library/generation/content-analytics";
import { AUDIO_MIME_TYPE, uploadSpeechClip } from "./_utils/speech-clips";
import { uploadAudio } from "./upload-audio";

/**
 * Where a clip is stored: a word, sentence, alphabet card or staff fix under its organization, or a
 * speech clip, private to its owner when it has one.
 */
export type ClipDestination =
  | { kind: "library"; orgSlug: string }
  | { kind: "speechClip"; ownerId: string | null };

/** Every voicing a workflow pays for carries its run, so its cost reads back to that run. */
export type ClipAnalytics = ContentAnalytics & { traceId: string };

/** Other learners can ask for a clip any time, so a check before it's shown doesn't queue behind flex work. */
export const STRICT_CHECK_TIER = chooseServiceTier({ wait: "soon" });

/** A voicing stored but not yet shown: its file is deleted unless a caller saves it. */
export type ClipCandidate = { durationMs: number; provenance: SpeechProvenance; url: string };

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
  const personal = destination.kind === "speechClip" && destination.ownerId !== null;
  return { ...analytics, contentScope: personal ? ("personal" as const) : ("shared" as const) };
}

/** Internal workflow bridge: at most one paid call, a single word's IPA. */
export function planClip({
  analytics,
  checkEnding,
  destination,
  language,
  reading,
  skipModels,
  text,
  usage,
}: ClipText & {
  analytics: ClipAnalytics;
  checkEnding?: boolean;
  skipModels?: readonly string[];
  usage?: LanguageAudioUsage;
}): Promise<ClipVoicingPlan> {
  return planClipVoicing({
    analytics: toContext({ analytics, destination }),
    ...(checkEnding === undefined ? {} : { checkEnding }),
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
      : await uploadSpeechClip({ audio, format, language, ownerId: destination.ownerId });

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
  requestedModel,
  usage,
  ...clip
}: ClipText & {
  analytics: ClipAnalytics;
  lookAlike: LookAlike | null;
  model: SpeechModelName;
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

/** Internal workflow bridge: one paid call, one listen for the requested reading. */
export async function hearCandidateReading({
  analytics,
  lookAlike,
  url,
  ...clip
}: ClipText & {
  analytics: ClipAnalytics;
  lookAlike: LookAlike | null;
  url: string;
}): Promise<ClipReading> {
  const { data: audio } = await readStoredFile({ url });

  if (clip.reading) {
    const { data } = await checkClipReading({
      analytics: toContext({ analytics, destination: clip.destination }),
      audio,
      language: clip.language,
      mediaType: AUDIO_MIME_TYPE,
      reading: clip.reading,
      text: clip.text,
    });

    return data.reading === "right" && data.heard ? "native" : "nonNative";
  }

  if (!lookAlike) {
    throw new Error("Missing reading for a pronunciation check");
  }

  return hearClipReading({
    analytics: toContext({ analytics, destination: clip.destination }),
    audio,
    language: clip.language,
    lookAlike,
    text: clip.text,
  });
}

/** Internal workflow bridge: deletes voicings no caller saved. */
export async function discardClipCandidates({ urls }: { urls: readonly string[] }): Promise<void> {
  await Promise.all(urls.map((url) => deleteStoredFile({ url })));
}
