import "server-only";
import { isBlockedTestCall } from "@zoonk/utils/blocked-test-call";
import { MS_PER_SECOND } from "@zoonk/utils/date";
import { safeAsync, withoutPayload } from "@zoonk/utils/error";
import { type TTSVoice } from "@zoonk/utils/languages";
import { type AiGenerationContext } from "../../provenance/ai-generation-event";
import { type TaskProvenance } from "../../provenance/task-provenance";
import { decodeSpeechWav, encodeMp3 } from "./convert-wav-to-mp3";
import alphabetSymbolPrompt from "./generate-language-audio-alphabet-symbol.prompt.md";
import {
  DEFAULT_LANGUAGE_AUDIO_VOICE,
  type WordReading,
  getLanguageAudioPrompt,
} from "./language-audio-prompt";
import { type LookAlike } from "./plan-clip-voicing";
import { generateRecordedSpeech } from "./recorded-speech";
import { assertExpectedAudioSize, getMaxSeconds } from "./speech-limits";
import { type SpeechModelName } from "./speech-models";

const TASK = "language-audio";

export type LanguageAudioUsage = "alphabetSymbol";

const usagePrompts = { alphabetSymbol: alphabetSymbolPrompt } satisfies Record<
  LanguageAudioUsage,
  string
>;

export type VoicedClip = {
  audio: Uint8Array;
  durationMs: number;
  format: "mp3";
  provenance: TaskProvenance;
};

/**
 * `rejected`: the voice answered, so it was paid for, but its audio is oversized, malformed, silent
 * or overlong, and asking the same model again would pay for the same kind of answer.
 * `unavailable`: the request failed after the AI SDK and Gateway's own retries; nothing was paid.
 */
export type ClipVoicing =
  | { clip: VoicedClip; status: "voiced" }
  | { reason: string; status: "rejected" | "unavailable" };

/** A failed request names its provider error's kind and status, never the text it quoted. */
function toReason(error: Error): string {
  return withoutPayload(error).message;
}

/**
 * One paid call: one model reads the text once. Its failures come back as values so the caller
 * moves to the next model instead of paying this one again; only the test kill switch and the MP3
 * encoder throw, since no other model fixes either.
 */
export async function voiceClipWithModel({
  analytics,
  language,
  lookAlike,
  model,
  requestedModel,
  reading,
  text,
  usage,
  voice = DEFAULT_LANGUAGE_AUDIO_VOICE,
}: {
  analytics?: AiGenerationContext;
  language: string;
  lookAlike: LookAlike | null;
  model: SpeechModelName;
  requestedModel: SpeechModelName;
  reading?: WordReading;
  text: string;
  usage?: LanguageAudioUsage;
  voice?: TTSVoice;
}): Promise<ClipVoicing> {
  const maxSeconds = getMaxSeconds(text);

  const { instructions, promptVersion } = getLanguageAudioPrompt({
    ...(lookAlike ? { ipa: lookAlike.ipa } : {}),
    language,
    model,
    reading,
    usagePrompt: usage ? usagePrompts[usage] : "",
    voice,
  });

  const spoken = await safeAsync(() =>
    generateRecordedSpeech({
      analytics,
      instructions,
      language,
      model,
      promptVersion,
      requestedModel,
      task: TASK,
      text,
      voice,
    }),
  );

  if (spoken.error) {
    if (isBlockedTestCall(spoken.error)) {
      throw spoken.error;
    }

    return { reason: toReason(spoken.error), status: "unavailable" };
  }

  const { audio: wavAudio, provenance } = spoken.data;

  const decoded = await safeAsync(async () => {
    assertExpectedAudioSize({ audio: wavAudio, maxSeconds, model });
    return decodeSpeechWav({ audio: wavAudio, maxSeconds, model });
  });

  if (decoded.error) {
    return { reason: toReason(decoded.error), status: "rejected" };
  }

  const { audio, durationSeconds } = await encodeMp3(decoded.data);

  return {
    clip: {
      audio,
      durationMs: Math.round(durationSeconds * MS_PER_SECOND),
      format: "mp3",
      provenance,
    },
    status: "voiced",
  };
}
