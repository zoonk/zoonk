import "server-only";
import { type GoogleTranscriptionModelOptions } from "@ai-sdk/google";
import { type OpenAITranscriptionModelOptions } from "@ai-sdk/openai";
import { detectMediaType } from "@ai-sdk/provider-utils";
import { getBaseLanguage } from "@zoonk/utils/languages";
import { type TranscriptionResult, transcribe } from "ai";
import { getModelFamily } from "../../_utils/model-family";
import { getVoiceProtection } from "../../data-protection";
import { zoonkGateway } from "../../gateway";
import {
  type CallUsage,
  GATEWAY_PRICES,
  addGatewayCharge,
  computeCallCostUsd,
} from "../../pricing/call-cost";
import { type AiGenerationContext } from "../../provenance/ai-generation-event";
import { readGatewayMetadata } from "../../provenance/gateway-metadata";
import { type TaskRunDetails, startTaskRun } from "../../provenance/run-task-generation";
import { type TaskProvenance } from "../../provenance/task-provenance";

/** Fish Audio's transcription is left out: only providers that train on prompts serve it. */
export const TRANSCRIPTION_MODELS = [
  "openai/gpt-transcribe",
  "google/gemini-3.5-transcribe",
  "google/gemini-transcribe-1",
  "microsoft/mai-transcribe-2",
  "microsoft/mai-transcribe-2.5",
  "spacexai/grok-stt",
] as const;

export type TranscriptionModelId = (typeof TRANSCRIPTION_MODELS)[number];

/**
 * No expected words: as keywords they hid three more mistakes. In the `transcribe-speech` eval, MAI
 * Transcribe 2.5 kept fewer right readings and rejects WebM (#3798), and Gemini Transcribe 1 marked
 * more right readings wrong on real recordings (10 Dec 2026).
 */
const defaultModel: TranscriptionModelId = "openai/gpt-transcribe";

/**
 * Says whether anyone spoke when the default model's transcript has none of the expected words; its
 * text is never graded. The default also writes "" for real one-syllable words ("vin", "pão"),
 * which this one heard in the `transcribe-speech` eval while staying silent on noise (10 Dec 2026).
 */
export const NO_SPEECH_CHECK_MODEL: TranscriptionModelId = "google/gemini-transcribe-1";

/** Never includes the expected answer, which would bias the model toward "hearing" it. */
const TRANSCRIPTION_PROMPT =
  "A language learner is practicing. Write exactly the words you hear, including mispronounced words, wrong grammar and wrong words. Never correct them.";

/** Changes to how models are called that the prompt text doesn't show. */
const TRANSCRIPTION_VERSION = "5";

export type TranscribeSpeechParams = {
  practice?: boolean;
  audio: Uint8Array;
  language: string;
  model?: TranscriptionModelId;
  analytics?: AiGenerationContext;
};

export type SpeechTranscript = { text: string };

/**
 * Given the locale, MAI-Transcribe rejects a language it can't hear instead of guessing one. Gemini
 * guesses the language without one: it wrote French "un" as 啊 and Portuguese "Cem" as Spanish "Sí".
 */
function getProviderOptions(language: string, prompt: string) {
  const code = getBaseLanguage(language);

  return {
    azure: { locales: [code], transcribeStyle: "verbatim" },
    gateway: getVoiceProtection(),
    google: { languageCodes: [code] } satisfies GoogleTranscriptionModelOptions,
    openai: { language: code, prompt } satisfies OpenAITranscriptionModelOptions,
  };
}

/**
 * A model priced per second is billed by the length it reports. Google's models report no length
 * and bill audio and text tokens the gateway doesn't pass on, so the price the gateway reports for
 * the call is what our key paid.
 */
function getUsageUsd({
  gatewayCostUsd,
  model,
  usage,
}: {
  gatewayCostUsd?: number;
  model: string;
  usage: CallUsage;
}): number | undefined {
  const pricedPerSecond = GATEWAY_PRICES.models[model]?.perSecond !== undefined;

  return pricedPerSecond && usage.audioSeconds !== undefined
    ? computeCallCostUsd({ model, usage })
    : gatewayCostUsd;
}

function buildTranscriptionProvenance({
  details,
  requestedModel,
  result,
}: {
  details: TaskRunDetails;
  requestedModel: TranscriptionModelId;
  result: Pick<TranscriptionResult, "durationInSeconds" | "providerMetadata">;
}): TaskProvenance {
  const gateway = readGatewayMetadata(result.providerMetadata);
  const model = gateway.servedModel ?? requestedModel;
  const usage = { audioSeconds: result.durationInSeconds };

  return {
    ...details,
    costUsd: addGatewayCharge({
      charge: gateway.charge,
      usageUsd: getUsageUsd({ gatewayCostUsd: gateway.costUsd, model, usage }),
    }),
    credential: gateway.credential,
    gatewayCostUsd: gateway.costUsd,
    model,
    provider: gateway.servedProvider ?? getModelFamily(model),
    requestedModel,
    usage,
  };
}

async function recordingForModel({
  audio,
  model,
}: {
  audio: Uint8Array;
  model: TranscriptionModelId;
}) {
  if (
    !model.startsWith("microsoft/mai-transcribe-") ||
    detectMediaType({ data: audio }) !== "audio/webm"
  ) {
    return audio;
  }

  const { wrapOpusInOgg } = await import("./_utils/opus-recording");
  return wrapOpusInOgg(audio);
}

/**
 * Microsoft lists Ogg/Opus. MAI 2.5 also took MP4/AAC through Gateway (13 Dec 2026). Keep it opt-in until
 * paired recordings establish grading quality and total wait. A refusal (e.g. Irish or Malagasy)
 * still goes to the recording judge in core, with the original audio.
 */
export async function transcribeSpeech({
  analytics,
  audio: recording,
  language,
  model = defaultModel,
  practice = false,
}: TranscribeSpeechParams) {
  const prompt = practice
    ? "Transcribe this short speech verbatim. Preserve repetitions, false starts and mistakes. Never complete a phrase or add words. Return empty text for silence, breathing or background noise alone."
    : TRANSCRIPTION_PROMPT;

  const run = startTaskRun({
    analytics,
    promptVersion: TRANSCRIPTION_VERSION,
    systemPrompt: prompt,
    task: "transcribe-speech",
  });

  const audio = await recordingForModel({ audio: recording, model });

  const result = await run.attempt(
    () =>
      transcribe({
        audio,
        model: zoonkGateway.transcriptionModel(model),
        providerOptions: getProviderOptions(language, prompt),
      }),
    model,
  );

  const provenance = await run.finish((details) =>
    buildTranscriptionProvenance({ details, requestedModel: model, result }),
  );

  return { data: { text: result.text.trim() } satisfies SpeechTranscript, provenance };
}
