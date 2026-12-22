import {
  JEV_MODEL_ID,
  LUNA_DECISIONS_MODEL_ID,
  isNativeEvaluationModel,
} from "@zoonk/ai/evaluate/evaluation-models";
import { type Reasoning } from "@zoonk/ai/provider-options";
import { type OutputEntry, type RegisteredTask } from "./types";

type ModelKind = "generation" | "evaluation" | "image" | "realtime" | "speech" | "transcription";

export type ModelConfig = {
  id: string;
  name: string;
  kind: ModelKind;
  gatewayModelId: string;
  reasoning?: Reasoning;
  /** Why the model takes no new runs; its saved outputs and scores stay readable. */
  retired?: string;
};

type ListedModel = { id: string; name: string; retired?: string };

export const DEFAULT_REASONING: Reasoning = "provider-default";

export function generationModelSettings(model: ModelConfig) {
  return { model: model.gatewayModelId, reasoning: model.reasoning };
}

const REASONING_OPTIONS = [
  { label: "Provider default", value: DEFAULT_REASONING },
  { label: "None", value: "none" },
  { label: "Minimal", value: "minimal" },
  { label: "Low", value: "low" },
  { label: "Medium", value: "medium" },
  { label: "High", value: "high" },
  { label: "Extra high", value: "xhigh" },
] as const satisfies readonly { label: string; value: Reasoning }[];

const GENERATION_MODELS: ListedModel[] = [
  { id: "anthropic/claude-opus-5.6", name: "claude-opus-5.6" },
  { id: "anthropic/claude-opus-5.5", name: "claude-opus-5.5" },
  { id: "anthropic/claude-fable-5.2", name: "claude-fable-5.2" },
  { id: "anthropic/claude-fable-5.1", name: "claude-fable-5.1" },
  { id: "anthropic/claude-sonnet-5.6", name: "claude-sonnet-5.6" },
  { id: "anthropic/claude-sonnet-5.5", name: "claude-sonnet-5.5" },
  { id: "anthropic/claude-sonnet-5", name: "claude-sonnet-5" },
  { id: "anthropic/claude-haiku-5.5", name: "claude-haiku-5.5" },
  { id: "anthropic/claude-haiku-4.5", name: "claude-haiku-4.5" },
  { id: "deepseek/deepseek-v4.1-flash-1214", name: "deepseek-v4.1-flash-1214" },
  { id: "deepseek/deepseek-v4-pro", name: "deepseek-v4-pro" },
  { id: "deepseek/deepseek-v4-flash", name: "deepseek-v4-flash" },
  { id: "google/gemini-helium", name: "gemini-helium" },
  { id: "google/gemini-4-carbon", name: "gemini-4-carbon" },
  { id: "google/gemini-4-neon", name: "gemini-4-neon" },
  { id: "google/gemini-4-hydrogen", name: "gemini-4-hydrogen" },
  {
    id: "google/gemini-4-argon",
    name: "gemini-4-argon",
    retired:
      "Google shuts it down on 15 Dec 2026 and sends its calls to Gemini 4 Carbon, so a new run would save Carbon's answers under Argon's name.",
  },
  { id: "google/gemini-3.8-flash", name: "gemini-3.8-flash" },
  { id: "google/gemini-3.6-flash", name: "gemini-3.6-flash" },
  { id: "google/gemini-3.5-flash-lite", name: "gemini-3.5-flash-lite" },
  { id: "google/gemini-3.1-pro-preview", name: "gemini-3.1-pro" },
  {
    id: "google/gemini-3.1-flash-lite",
    name: "gemini-3.1-flash-lite",
    retired:
      "Google shuts it down on 7 May 2027, and production stopped using it on 5 Dec 2026 (MiMo V2.6 Flash checks clip endings now).",
  },
  { id: "google/gemini-3-flash", name: "gemini-3-flash" },
  { id: "google/gemini-omni-1.2-flash", name: "gemini-omni-1.2-flash" },
  { id: "openai/gpt-6.3-astra", name: "gpt-6.3-astra" },
  { id: "openai/gpt-6.2-astra", name: "gpt-6.2-astra" },
  { id: "openai/gpt-6.2-sol", name: "gpt-6.2-sol" },
  { id: "openai/gpt-6-astra", name: "gpt-6-astra" },
  { id: "openai/gpt-6.1-sol", name: "gpt-6.1-sol" },
  { id: "openai/gpt-6.1-terra", name: "gpt-6.1-terra" },
  { id: "openai/gpt-6-sol", name: "gpt-6-sol" },
  { id: "openai/gpt-6-luna", name: "gpt-6-luna" },
  { id: "openai/gpt-5.6-sol", name: "gpt-5.6-sol" },
  { id: "openai/gpt-5.6-terra", name: "gpt-5.6-terra" },
  { id: "openai/gpt-5.6-luna", name: "gpt-5.6-luna" },
  { id: "openai/gpt-5.5", name: "gpt-5.5" },
  { id: "openai/gpt-5.4-mini", name: "gpt-5.4-mini" },
  { id: "meta/muse-glimmer-1.5", name: "muse-glimmer-1.5" },
  { id: "meta/muse-ember-1.1", name: "muse-ember-1.1" },
  { id: "meta/muse-ember", name: "muse-ember" },
  { id: "meta/muse-spark-open", name: "muse-spark-open" },
  { id: "quiverai/arrow-2.5-telos", name: "arrow-2.5-telos" },
  { id: "xiaomi/mimo-v2.6-pro", name: "mimo-v2.6-pro" },
  { id: "xiaomi/mimo-v2.6-flash", name: "mimo-v2.6-flash" },
  { id: "moonshotai/kimi-k3.1-pro", name: "kimi-k3.1-pro" },
  { id: "alibaba/qwen4-35b-a3b", name: "qwen4-35b-a3b" },
  { id: "minimax/minimax-m4", name: "minimax-m4" },
  { id: "spacexai/grok-4.7", name: "grok-4.7" },
  { id: "amazon/ergo-1.0", name: "ergo-1.0" },
];

const EVALUATION_MODELS: { gatewayModelId: string; name: string; retired?: string }[] = [
  { gatewayModelId: JEV_MODEL_ID, name: "jev" },
  { gatewayModelId: "typesafe-ai/jev-1.14.0", name: "jev-1.14.0" },
  { gatewayModelId: "typesafe-ai/jev-1.16.0", name: "jev-1.16.0" },
  { gatewayModelId: "baseten/joey-1", name: "joey-1" },
  { gatewayModelId: "baseten/elephant-1", name: "elephant-1" },
  { gatewayModelId: "baseten/mammoth-1", name: "mammoth-1" },
  { gatewayModelId: "microsoft/microsoft-decision-1", name: "microsoft-decision-1" },
  { gatewayModelId: "perplexity/pplx-decider-flash-v1.2", name: "pplx-decider-flash-v1.2" },
  { gatewayModelId: "perplexity/pplx-decider-v1.2", name: "pplx-decider-v1.2" },
  { gatewayModelId: "perplexity/pplx-decider-flash-v1.3", name: "pplx-decider-flash-v1.3" },
  { gatewayModelId: "perplexity/pplx-decider-v1.3", name: "pplx-decider-v1.3" },
  { gatewayModelId: LUNA_DECISIONS_MODEL_ID, name: "gpt-6-luna-decisions" },
  {
    gatewayModelId: "liquid/d1",
    name: "liquid-d1",
    retired: "The AI Gateway no longer serves it (3 Dec 2026). Liquid d1.2 replaced it.",
  },
  { gatewayModelId: "google/gemini-decision-1", name: "gemini-decision-1" },
  { gatewayModelId: "google/gemini-decision-2", name: "gemini-decision-2" },
  { gatewayModelId: "openai/gpt-6-luna", name: "gpt-6-luna (evaluation)" },
  { gatewayModelId: "google/gemini-3.5-flash-lite", name: "gemini-3.5-flash-lite (evaluation)" },
  { gatewayModelId: "anthropic/claude-haiku-5.5", name: "claude-haiku-5.5 (evaluation)" },
  { gatewayModelId: "anthropic/claude-haiku-4.5", name: "claude-haiku-4.5 (evaluation)" },
];

const IMAGE_MODELS: ListedModel[] = [
  { id: "openai/gpt-image-2.5-flare", name: "gpt-image-2.5-flare" },
  { id: "openai/gpt-image-2.5-sunburst", name: "gpt-image-2.5-sunburst" },
  {
    id: "openai/gpt-image-2",
    name: "gpt-image-2",
    retired: "OpenAI shuts it down on 10 Feb 2027. GPT Image 2.6 Sunburst and Flare replace it.",
  },
  { id: "microsoft/mai-image-2.6", name: "mai-image-2.6" },
  { id: "microsoft/mai-image-2.6-flash", name: "mai-image-2.6-flash" },
  { id: "microsoft/mai-image-2.7", name: "mai-image-2.7" },
  { id: "microsoft/mai-image-2.7-flash", name: "mai-image-2.7-flash" },
  { id: "bytedance/seedream-5.0-pro", name: "seedream-5.0-pro" },
  { id: "google/gemini-nano-banana-3", name: "gemini-nano-banana-3" },
  { id: "meta/muse-image-2.0", name: "muse-image-2.0" },
  { id: "bfl/flux-3.1-image", name: "flux-3.1-image" },
  { id: "bfl/flux-3-image", name: "flux-3-image" },
];

const SPEECH_MODELS: ListedModel[] = [
  { id: "google/gemini-3.8-flash-tts", name: "gemini-3.8-flash-tts" },
  { id: "google/gemini-3.8-flash-lite-tts", name: "gemini-3.8-flash-lite-tts" },
  { id: "microsoft/mai-voice-2.1-flash", name: "mai-voice-2.1-flash" },
  ...[
    { id: "fish-audio/s3-pro", name: "s3-pro" },
    { id: "assemblyai/tts-1", name: "assemblyai-tts-1" },
    { id: "elevenlabs/eleven-flash-v2", name: "eleven-flash-v2" },
    { id: "elevenlabs/eleven-v4-turbo", name: "eleven-v4-turbo" },
    { id: "elevenlabs/eleven-v4", name: "eleven-v4" },
  ].map((model) => ({
    ...model,
    retired:
      "Rejected on 2 Dec 2026: it ignores the IPA hint for look-alike words, and no endpoint rules out training on learner input, so production refuses to voice with it.",
  })),
];

const TRANSCRIPTION_MODELS: ListedModel[] = [
  { id: "openai/gpt-transcribe", name: "gpt-transcribe" },
  { id: "google/gemini-3.5-transcribe", name: "gemini-3.5-transcribe" },
  { id: "google/gemini-transcribe-1", name: "gemini-transcribe-1" },
  { id: "microsoft/mai-transcribe-2", name: "mai-transcribe-2" },
  { id: "microsoft/mai-transcribe-2.5", name: "mai-transcribe-2.5" },
  { id: "spacexai/grok-stt", name: "grok-stt" },
];

const REALTIME_MODELS: ListedModel[] = [
  { id: "openai/gpt-live-1.2", name: "gpt-live-1.2" },
  { id: "openai/gpt-live-1.1", name: "gpt-live-1.1" },
  {
    id: "openai/gpt-live-1",
    name: "gpt-live-1",
    retired: "OpenAI shuts it down on 1 Jun 2027. GPT-Live 1.1 replaces it.",
  },
  { id: "google/gemini-live-1", name: "gemini-live-1" },
  {
    id: "google/gemini-live-duplex-1",
    name: "gemini-live-duplex-1",
    retired:
      "Through AI Gateway (21 Dec 2026) it closes the session on any text sent during a call, so it can't take the app's cues or typed replies, and it bills $0.09 a minute to GPT-Live's $0.05.",
  },
  { id: "meta/muse-realtime-voice-1.0", name: "muse-realtime-voice-1.0" },
  { id: "google/gemini-4-live", name: "gemini-4-live" },
];

export const EVAL_MODELS: ModelConfig[] = [
  ...GENERATION_MODELS.map((model) => ({
    ...model,
    gatewayModelId: model.id,
    kind: "generation" as const,
  })),
  ...EVALUATION_MODELS.map((model) => ({
    ...model,
    id: isNativeEvaluationModel(model.gatewayModelId)
      ? model.gatewayModelId
      : `${model.gatewayModelId}/evaluation`,
    kind: "evaluation" as const,
  })),
  ...IMAGE_MODELS.map((model) => ({ ...model, gatewayModelId: model.id, kind: "image" as const })),
  ...SPEECH_MODELS.map((model) => ({
    ...model,
    gatewayModelId: model.id,
    kind: "speech" as const,
  })),
  ...TRANSCRIPTION_MODELS.map((model) => ({
    ...model,
    gatewayModelId: model.id,
    kind: "transcription" as const,
  })),
  ...REALTIME_MODELS.map((model) => ({
    ...model,
    gatewayModelId: model.id,
    kind: "realtime" as const,
  })),
];

export function assertTakesNewRuns(model: ModelConfig) {
  if (model.retired) {
    throw new Error(`${model.name} takes no new runs. ${model.retired}`);
  }
}

export function onlyClassifies({
  task,
  model,
}: {
  task: RegisteredTask;
  model: ModelConfig | null;
}) {
  return Boolean(task.evaluationLabel && model?.kind === "evaluation");
}

/** Whether the model produces what the task outputs (text, an image, speech, a live call). */
export function supportsModel(task: RegisteredTask, model: ModelConfig): boolean {
  if (
    task.output ||
    model.kind === "image" ||
    model.kind === "realtime" ||
    model.kind === "speech" ||
    model.kind === "transcription"
  ) {
    return task.output === model.kind;
  }

  return model.kind === "generation" || Boolean(task.evaluate);
}

export function getReasoningLabel(reasoning: Reasoning | "unknown" | "mixed"): string {
  return REASONING_OPTIONS.find((option) => option.value === reasoning)?.label ?? reasoning;
}

export function getModelDisplayName({
  model,
  outputs,
}: {
  model: ModelConfig;
  outputs: OutputEntry[];
}): string {
  if (model.kind !== "generation") {
    return model.name;
  }

  const labels = new Set(
    outputs.map(({ generation }) => {
      const level = getReasoningLabel(generation?.reasoning ?? model.reasoning ?? "unknown");
      return generation?.inherited ? `${level} inherited` : level;
    }),
  );

  const requested = model.reasoning ? getReasoningLabel(model.reasoning) : "Task default";
  return `${model.name} (${labels.size > 0 ? [...labels].toSorted().join(", ") : requested})`;
}

export function parseReasoning(value: string | null): Reasoning | null {
  return REASONING_OPTIONS.find((option) => option.value === value)?.value ?? null;
}

function parseReasoningVariantId(
  modelId: string,
): { configuredModelId: string; reasoning?: Reasoning } | null {
  const separatorIndex = modelId.lastIndexOf(":");

  if (separatorIndex === -1) {
    return { configuredModelId: modelId };
  }

  const reasoning = parseReasoning(modelId.slice(separatorIndex + 1));

  if (!reasoning) {
    return null;
  }

  return { configuredModelId: modelId.slice(0, separatorIndex), reasoning };
}

export function getModelById(modelId: string): ModelConfig | null {
  const variant = parseReasoningVariantId(modelId);
  const model = variant && EVAL_MODELS.find((item) => item.id === variant.configuredModelId);

  if (!model || (variant.reasoning && model.kind !== "generation")) {
    return null;
  }

  return variant.reasoning ? { ...model, id: modelId, reasoning: variant.reasoning } : model;
}
