import {
  type ModelPricing,
  type PriceTier,
  type TierRates,
  gatewayPricesSchema,
} from "./gateway-prices";
import gatewayPricesFile from "./gateway-prices.json";
import { PRICE_CHANGES, PRICE_OVERRIDES, RELEASE_OVERRIDES } from "./price-overrides";

const GATEWAY_LISTING = gatewayPricesSchema.parse(gatewayPricesFile);

export const GATEWAY_PRICES = {
  ...GATEWAY_LISTING,
  models: { ...GATEWAY_LISTING.models, ...PRICE_OVERRIDES },
  released: { ...GATEWAY_LISTING.released, ...RELEASE_OVERRIDES },
};

export type CallUsage = {
  /** Cached reads and writes included, as the AI SDK counts them. */
  inputTokens?: number;
  cacheReadTokens?: number;
  cacheWriteTokens?: number;
  /** Reasoning included, as the AI SDK counts them. */
  outputTokens?: number;
  audioSeconds?: number;
  characters?: number;
  images?: number;
  imageSize?: string;
};

type ServiceTier = keyof NonNullable<ModelPricing["serviceTiers"]>;

function getModelPricing({ at, model }: { at: Date; model: string }): ModelPricing | undefined {
  const change = PRICE_CHANGES.filter(
    (entry) => entry.model === model && new Date(entry.from).getTime() <= at.getTime(),
  ).toSorted((a, b) => new Date(b.from).getTime() - new Date(a.from).getTime())[0];

  return change?.pricing ?? GATEWAY_PRICES.models[model];
}

export function listPricesAt(at: Date): typeof GATEWAY_PRICES {
  const models = Object.entries(GATEWAY_PRICES.models).map(
    ([model, listed]) => [model, getModelPricing({ at, model }) ?? listed] as const,
  );

  return { ...GATEWAY_PRICES, models: Object.fromEntries(models) };
}

/**
 * From the gateway's own listing, not a provider's announced price, which can name a tier the
 * gateway's route for the model doesn't serve.
 */
export function getOfferedServiceTiers(model: string): ServiceTier[] {
  const tiers = GATEWAY_LISTING.models[model]?.serviceTiers ?? {};
  return (["flex", "priority"] as const).filter((tier) => tiers[tier]);
}

/** Long-context tiers switch on the prompt's size, so every rate of a call is picked by it. */
function getRate({
  base,
  inputTokens,
  tiers,
}: {
  base: number;
  inputTokens: number;
  tiers?: PriceTier[];
}): number {
  const tier = tiers?.find(
    (item) => inputTokens >= (item.min ?? 0) && (item.max === undefined || inputTokens < item.max),
  );

  return tier?.cost ?? base;
}

function isServiceTier(value: string | undefined): value is ServiceTier {
  return value === "flex" || value === "priority";
}

/**
 * A rate the tier doesn't list (a cache write, a long-context tier) scales from the standard one by
 * the tier's input ratio, the way providers price their tiers.
 */
function getTierScale({ pricing, serviceTier }: { pricing: ModelPricing; serviceTier?: string }): {
  rates: Partial<TierRates>;
  scale: number;
} {
  const tier = isServiceTier(serviceTier) ? pricing.serviceTiers?.[serviceTier] : undefined;

  if (!tier || pricing.input === 0) {
    return { rates: {}, scale: 1 };
  }

  return { rates: tier, scale: tier.input / pricing.input };
}

function priceTokens({
  pricing,
  serviceTier,
  usage,
}: {
  pricing: ModelPricing;
  serviceTier?: string;
  usage: CallUsage;
}): number {
  const inputTokens = usage.inputTokens ?? 0;
  const cacheReadTokens = usage.cacheReadTokens ?? 0;
  const cacheWriteTokens = usage.cacheWriteTokens ?? 0;
  const uncachedTokens = Math.max(0, inputTokens - cacheReadTokens - cacheWriteTokens);
  const { rates, scale } = getTierScale({ pricing, serviceTier });

  const rate = (
    base: number,
    tiers: PriceTier[] | undefined,
    tierRate: number | undefined,
  ): number => tierRate ?? getRate({ base, inputTokens, tiers }) * scale;

  const inputRate = rate(pricing.input, pricing.inputTiers, rates.input);

  const cacheReadRate = rate(
    pricing.inputCacheRead ?? pricing.input,
    pricing.inputCacheReadTiers,
    rates.inputCacheRead,
  );

  const cacheWriteRate = rate(
    pricing.inputCacheWrite ?? pricing.input,
    pricing.inputCacheWriteTiers,
    rates.inputCacheWrite,
  );

  const outputRate = rate(pricing.output, pricing.outputTiers, rates.output);

  return (
    uncachedTokens * inputRate +
    cacheReadTokens * cacheReadRate +
    cacheWriteTokens * cacheWriteRate +
    (usage.outputTokens ?? 0) * outputRate
  );
}

function getImagePrice({ pricing, size }: { pricing: ModelPricing; size?: string }): number {
  const sized = size === undefined ? undefined : pricing.perImageBySize?.[size];
  return sized ?? pricing.perImage ?? 0;
}

function priceUnits({ pricing, usage }: { pricing: ModelPricing; usage: CallUsage }): number {
  return (
    (usage.audioSeconds ?? 0) * (pricing.perSecond ?? 0) +
    (usage.characters ?? 0) * (pricing.perCharacter ?? 0) +
    (usage.images ?? 0) * getImagePrice({ pricing, size: usage.imageSize })
  );
}

/** The AI SDK counts reasoning inside output tokens, so it isn't added twice. */
export function priceCall({
  pricing,
  serviceTier,
  usage,
}: {
  pricing: ModelPricing;
  serviceTier?: string;
  usage: CallUsage;
}): number {
  return priceTokens({ pricing, serviceTier, usage }) + priceUnits({ pricing, usage });
}

/**
 * What AI Gateway debited from our credits for one call. When our own provider key paid (`byok`),
 * that's only the gateway's own fees, such as its per-search tool fees; when the gateway's
 * credentials paid (`system`), it covers the call's usage too.
 */
export type GatewayCharge = { coversUsage: boolean; usd: number };

export function addGatewayCharge<UsageUsd extends number | undefined>({
  charge,
  usageUsd,
}: {
  charge?: GatewayCharge;
  usageUsd: UsageUsd;
}): UsageUsd | number {
  if (!charge) {
    return usageUsd;
  }

  if (charge.coversUsage) {
    return charge.usd;
  }

  return usageUsd === undefined ? usageUsd : usageUsd + charge.usd;
}

/** The gateway lists a model's fast and batch prices as models of their own: `-fast` and `-batch`. */
export function findServedPricing({
  findPricing,
  model,
  serviceTier,
  speed,
}: {
  findPricing: (model: string) => ModelPricing | undefined;
  model: string;
  serviceTier?: string;
  speed?: "fast";
}): ModelPricing | undefined {
  const own = serviceTier === "batch" ? serviceTier : speed;
  return (own && findPricing(`${model}-${own}`)) || findPricing(model);
}

/**
 * Undefined when the model has no price and no gateway charge covers its usage, so an unknown
 * model never looks free.
 */
export function computeCallCostUsd({
  at = new Date(),
  charge,
  model,
  serviceTier,
  speed,
  usage,
}: {
  at?: Date;
  charge?: GatewayCharge;
  model: string;
  serviceTier?: string;
  speed?: "fast";
  usage: CallUsage;
}): number | undefined {
  const pricing = findServedPricing({
    findPricing: (candidate) => getModelPricing({ at, model: candidate }),
    model,
    serviceTier,
    speed,
  });

  return addGatewayCharge({
    charge,
    usageUsd: pricing ? priceCall({ pricing, serviceTier, usage }) : undefined,
  });
}
