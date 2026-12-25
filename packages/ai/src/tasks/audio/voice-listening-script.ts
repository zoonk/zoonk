import "server-only";
import { MS_PER_SECOND } from "@zoonk/utils/date";
import { type TTSVoice, getBaseLanguage } from "@zoonk/utils/languages";
import { type AiGenerationContext } from "../../provenance/ai-generation-event";
import { type TaskProvenance } from "../../provenance/task-provenance";
import { type ServiceTier } from "../../provider-options";
import { decodeSpeechWav, encodeMp3 } from "./convert-wav-to-mp3";
import { joinSpeech, splitSpokenText } from "./listening-audio-parts";
import {
  getListeningVoiceInstructions,
  getListeningVoicePromptVersion,
} from "./listening-voice-prompt";
import { generateRecordedSpeech } from "./recorded-speech";
import { assertExpectedAudioSize, getMaxSeconds } from "./speech-limits";
import { type SpeechModelName, getSpeakingModels, speechModels } from "./speech-models";

const TASK = "listening-audio";

/**
 * Flash Lite was as intelligible as Flash and nearly as natural at two thirds the price (10 Oct
 * 2026). Both share voices, so a failed line keeps its speaker's voice; OpenAI's voices differ.
 */
const LISTENING_SPEECH_MODELS: readonly SpeechModelName[] = [
  speechModels.geminiFlashLite,
  speechModels.geminiFlash,
];

type ListeningLine = { accent: string; text: string; voice: TTSVoice };

export type ListeningPart = ListeningLine & { turn: number };

type ListeningScript = { language: string; lines: readonly ListeningLine[] };

export function splitListeningParts({ language, lines }: ListeningScript): ListeningPart[] {
  const locale = getBaseLanguage(language);

  return lines.flatMap((line, turn) =>
    splitSpokenText({ locale, text: line.text }).map((text) => ({ ...line, text, turn })),
  );
}

type PartInput = {
  analytics?: AiGenerationContext;
  attempt: number;
  language: string;
  part: ListeningPart;
  serviceTier?: ServiceTier;
};

type RecordedPart = { audio: Uint8Array; text: string; model: string; turn: number };

function decodePart({ audio, model, text }: Omit<RecordedPart, "turn">) {
  const maxSeconds = getMaxSeconds(text);
  assertExpectedAudioSize({ audio, maxSeconds, model });
  return decodeSpeechWav({ audio, maxSeconds, model });
}

export async function voiceListeningPart({
  analytics,
  attempt,
  language,
  part,
  serviceTier,
}: PartInput): Promise<{ audio: Uint8Array; provenance: TaskProvenance }> {
  const models = getSpeakingModels({ candidates: LISTENING_SPEECH_MODELS, language });
  const [requestedModel] = models;
  const model = models[(attempt - 1) % models.length];

  if (!model || !requestedModel) {
    throw new Error(`No listening speech model for ${language} on attempt ${attempt}`);
  }

  const { accent, text, voice } = part;

  const { audio, provenance } = await generateRecordedSpeech({
    analytics,
    instructions: getListeningVoiceInstructions({ accent, language }),
    language,
    model,
    promptVersion: getListeningVoicePromptVersion(),
    requestedModel,
    ...(serviceTier ? { serviceTier } : {}),
    task: TASK,
    text,
    voice,
  });

  decodePart({ audio, model, text });
  return { audio, provenance };
}

export async function joinListeningParts(parts: readonly RecordedPart[]) {
  const joined = joinSpeech(parts.map((part) => ({ audio: decodePart(part), turn: part.turn })));
  const { audio, durationSeconds } = await encodeMp3(joined);
  return { audio, durationMs: Math.round(durationSeconds * MS_PER_SECOND), format: "mp3" as const };
}
