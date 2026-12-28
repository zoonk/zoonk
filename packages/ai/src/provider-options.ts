import { type GatewayProviderOptions } from "@ai-sdk/gateway";
import { type LanguageModelCallOptions } from "ai";
import { getModelFamily } from "./_utils/model-family";
import { getOfferedServiceTiers } from "./pricing/call-cost";
import { TASK_WAITS } from "./task-waits";

export type Reasoning = NonNullable<LanguageModelCallOptions["reasoning"]>;
export type ImageGenerationQuality = "auto" | "low" | "medium" | "high";

const providerOrderByModelPrefix = {
  anthropic: ["anthropic", "google", "vertex", "openai", "azure"],
  google: ["google", "vertex", "openai", "azure", "anthropic"],
  openai: ["openai", "azure", "google", "anthropic", "vertex"],
} satisfies Record<string, string[]>;

type SupportedModelPrefix = keyof typeof providerOrderByModelPrefix;

/**
 * The same model served faster at a higher price, for a call a learner is about to read; the
 * gateway reports the speed it served (`readGatewayMetadata`). `@ai-sdk/gateway` doesn't type it.
 */
export type ServedSpeed = "fast";

/** A bare id reasons like the model it backs up. */
export type FallbackModel =
  | string
  | { model: string; reasoning: Exclude<Reasoning, "provider-default"> };

/**
 * The gateway sends the call's `reasoning` to every model in a chain. A provider's own reasoning
 * option overrides it, but a provider without one takes another's (an `openai` effort reaches
 * Claude too), so a chain whose models reason differently names every provider's level. Only the
 * main model may lack an option of its own and reason at the call's level: Muse Ember's reasoning
 * didn't follow the others' options in real calls (25 Nov 2026).
 */
const reasoningOptionByProvider = {
  anthropic: (effort: Reasoning) =>
    effort === "none" ? { thinking: { type: "disabled" } } : { effort },
  google: (thinkingLevel: Reasoning) => ({ thinkingConfig: { thinkingLevel } }),
  openai: (reasoningEffort: Reasoning) => ({ reasoningEffort }),
};

type ReasoningProvider = keyof typeof reasoningOptionByProvider;

type ReasoningOptions = Partial<{
  [Provider in ReasoningProvider]: ReturnType<(typeof reasoningOptionByProvider)[Provider]>;
}>;

type ProviderOptionsResult = {
  gateway: Pick<GatewayProviderOptions, "models" | "order" | "serviceTier"> & {
    speed?: ServedSpeed;
  };
} & ReasoningOptions;

type ImageProviderOptionsResult = {
  gateway: Pick<GatewayProviderOptions, "models">;
  openai?: { background?: "transparent"; output_format: "webp"; quality: ImageGenerationQuality };
};

type ChainModel = { model: string; reasoning?: Reasoning };

function getChain({
  fallbackModels,
  model,
  reasoning,
  useFallback,
}: {
  fallbackModels: readonly FallbackModel[];
  model: string;
  reasoning?: Reasoning;
  useFallback: boolean;
}): [ChainModel, ...ChainModel[]] {
  const fallbacks = useFallback
    ? fallbackModels
        .map((entry) => (typeof entry === "string" ? { model: entry, reasoning } : entry))
        .filter((entry) => entry.model !== model)
    : [];

  return [{ model, reasoning }, ...fallbacks];
}

function isReasoningProvider(value: string): value is ReasoningProvider {
  return value in reasoningOptionByProvider;
}

function buildReasoningOptions(chain: readonly [ChainModel, ...ChainModel[]]): ReasoningOptions {
  const [main] = chain;

  if (chain.every((entry) => entry.reasoning === main.reasoning)) {
    return {};
  }

  const levels = new Map<ReasoningProvider, Reasoning>();

  for (const [index, { model, reasoning }] of chain.entries()) {
    const provider = getModelFamily(model);
    const hasOption = isReasoningProvider(provider);

    if (!reasoning || reasoning === "provider-default" || (index > 0 && !hasOption)) {
      throw new Error(`The gateway can't set ${model}'s reasoning apart from its chain`);
    }

    if (hasOption) {
      if ((levels.get(provider) ?? reasoning) !== reasoning) {
        throw new Error(`The gateway gives every ${provider} model in a chain one reasoning level`);
      }

      levels.set(provider, reasoning);
    }
  }

  return Object.fromEntries(
    [...levels].map(([provider, reasoning]) => [
      provider,
      reasoningOptionByProvider[provider](reasoning),
    ]),
  );
}

function getGatewayProviderOrder(model: string): GatewayProviderOptions["order"] {
  const modelPrefix = getModelFamily(model);

  if (!isSupportedModelPrefix(modelPrefix)) {
    return undefined;
  }

  return providerOrderByModelPrefix[modelPrefix];
}

function isSupportedModelPrefix(value: string): value is SupportedModelPrefix {
  return value in providerOrderByModelPrefix;
}

/**
 * MAI-Image-2.7-Flash matched or beat MAI-Image-2.6 on the lesson-image, course-icon and
 * mind-map-image evals at about a quarter of the cost (18 Nov 2026). The other no-training models
 * fell short: MAI-Image-2.7 draws flawed course icons, MAI-Image-2.6-Flash misdraws lesson scenes,
 * Seedream misspells words and Grok ignores `size`.
 */
const IMAGE_FALLBACK_MODELS = [
  "openai/gpt-image-2.5-sunburst",
  "microsoft/mai-image-2.7-flash",
] as const;

/**
 * These draw subjects OpenAI's models won't, but may train on prompts, so they only draw where
 * `allowsPromptTraining` allows it. Recraft refuses sizes outside its own list, such as 1024x1280.
 * FLUX 3.1 replaced FLUX 3 at $15 against $48 per 1k lesson images and 4.4 s against 16.3 s p50;
 * the owner preferred it blind in 7 of 9 cases (comparison `lesson-image/flux-3-1-paired`, 9 Dec
 * 2026).
 */
const TRAINING_IMAGE_FALLBACKS: readonly { model: string; sizes?: readonly string[] }[] = [
  { model: "bfl/flux-3.1-image" },
  { model: "recraft/recraft-v4.1-utility", sizes: ["1024x1024"] },
];

function getImageFallbackModels({
  fallbackModels,
  promptTraining,
  size,
  useFallback,
}: {
  fallbackModels: readonly string[];
  promptTraining: boolean;
  size: string;
  useFallback: boolean;
}): string[] {
  if (!useFallback) {
    return [];
  }

  const training = promptTraining
    ? TRAINING_IMAGE_FALLBACKS.filter(({ sizes }) => !sizes || sizes.includes(size))
    : [];

  return [...fallbackModels, ...training.map(({ model }) => model)];
}

function hasFamily({ family, models }: { family: string; models: readonly string[] }): boolean {
  return models.some((model) => getModelFamily(model) === family);
}

/** Muse refuses the call ("unknown parameter `quality`"), even beside `meta` options of its own. */
function refusesOpenAIOptions(models: readonly string[]): boolean {
  return hasFamily({ family: "meta", models });
}

/**
 * OpenAI's models need their options: without `quality`, Flare took 75 s and $0.21 for a mind map
 * instead of 12 s and $0.01 (21 Dec 2026). Other makers ignore them.
 */
function canShareImageCall(models: readonly string[]): boolean {
  return !(refusesOpenAIOptions(models) && hasFamily({ family: "openai", models }));
}

export type ImageCall = { model: string; providerOptions: ImageProviderOptionsResult };

/**
 * The gateway sends one set of options to every model of a call, so a model that can't take the
 * ones before it starts a call of its own, made when the call before it fails (`runImageChain`).
 * Evals turn `useFallback` off, so each image comes from the model under test.
 */
export function buildImageCalls({
  background,
  fallbackModels = IMAGE_FALLBACK_MODELS,
  model,
  promptTraining,
  quality,
  size,
  useFallback,
}: {
  background?: "transparent";
  fallbackModels?: readonly string[];
  model: string;
  promptTraining: boolean;
  quality: ImageGenerationQuality;
  size: string;
  useFallback: boolean;
}): ImageCall[] {
  const calls: [string, ...string[]][] = [[model]];

  for (const next of getImageFallbackModels({
    fallbackModels,
    promptTraining,
    size,
    useFallback,
  })) {
    const current = calls.at(-1);

    if (current && canShareImageCall([...current, next])) {
      current.push(next);
    } else {
      calls.push([next]);
    }
  }

  return calls.map(([first, ...models]) => ({
    model: first,
    providerOptions: {
      gateway: { models },
      ...(!refusesOpenAIOptions([first, ...models]) && {
        openai: { ...(background ? { background } : {}), output_format: "webp", quality },
      }),
    },
  }));
}

/**
 * `flex` is best effort at about half the price; `priority` is faster at about twice. Only OpenAI
 * and Google models take a tier: a call that falls back to Anthropic answers at the standard one.
 */
export type ServiceTier = Extract<GatewayProviderOptions["serviceTier"], "flex" | "priority">;

/**
 * `bounded`: shared content very likely read again (an exam's or a language's, or a lesson other
 * goals already plan); `library`: shared content that may serve one learner; `personal`: one
 * learner's own.
 */
export type CallReuse = "bounded" | "library" | "personal";

/** `learner` blocks the next interaction, `soon` is needed within minutes, `later` can queue. */
export type CallWait = "learner" | "later" | "soon";

/**
 * A learner's wait gets `priority`; prepared-ahead work uses the standard tier, and background
 * work gets `flex`.
 */
export function chooseServiceTier({ wait }: { wait: CallWait }): ServiceTier | undefined {
  if (wait === "later") {
    return "flex";
  }

  if (wait === "learner") {
    return "priority";
  }

  return undefined;
}

export type TaskId = keyof typeof TASK_WAITS;

export function taskServiceTier(task: TaskId): ServiceTier | undefined {
  return chooseServiceTier({ wait: TASK_WAITS[task] });
}

/**
 * A provider refuses a tier its model doesn't offer (GPT-6.2 Sol has no flex), and the gateway then
 * retries the call on its own credits instead of our key. The first model in the chain that takes
 * tiers decides, since Anthropic's models take none.
 */
export function getOfferedServiceTier({
  chain,
  serviceTier,
}: {
  chain: readonly ChainModel[];
  serviceTier: ServiceTier | undefined;
}): ServiceTier | undefined {
  const tiered = chain
    .map(({ model }) => getOfferedServiceTiers(model))
    .find((tiers) => tiers.length > 0);

  return serviceTier && tiered?.includes(serviceTier) ? serviceTier : undefined;
}

/**
 * Every model in a chain gets the same sampling settings, so tasks leave them at the defaults:
 * Anthropic's models from Opus 4.7 and OpenAI's reasoning models drop them, and Google advises
 * against lowering Gemini 3's temperature. Pass the call's `reasoning` when a fallback names its
 * own.
 */
export function buildProviderOptions({
  model,
  reasoning,
  serviceTier,
  speed,
  useFallback,
  fallbackModels,
}: {
  model: string;
  reasoning?: Reasoning;
  serviceTier: ServiceTier | undefined;
  speed?: ServedSpeed;
  useFallback: boolean;
  fallbackModels: readonly FallbackModel[];
}): ProviderOptionsResult {
  const chain = getChain({ fallbackModels, model, reasoning, useFallback });
  const [, ...fallbacks] = chain;
  const order = getGatewayProviderOrder(model);
  const tier = getOfferedServiceTier({ chain, serviceTier });

  return {
    ...buildReasoningOptions(chain),
    gateway: {
      models: fallbacks.map((entry) => entry.model),
      ...(order ? { order } : {}),
      ...(tier ? { serviceTier: tier } : {}),
      ...(speed ? { speed } : {}),
    },
  };
}
