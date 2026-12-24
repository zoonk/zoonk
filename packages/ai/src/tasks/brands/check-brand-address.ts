import "server-only";
import { Output, generateText } from "ai";
import { z } from "zod";
import { formatUntrustedInput } from "../../evaluate/untrusted-input";
import { type AiGenerationContext } from "../../provenance/ai-generation-event";
import { runTaskGeneration } from "../../provenance/run-task-generation";
import { type Reasoning, buildProviderOptions, taskServiceTier } from "../../provider-options";
import systemPrompt from "./check-brand-address.prompt.md";

/**
 * On 44 names, three runs each at production's tier, Haiku and Luna without reasoning refused all 75
 * bad ones and wrongly refused 3 of 57 ordinary ones, in under a second. Haiku costs less. Flash Lite
 * let 2 of 75 through at three times Haiku's price. The decision models are ten times cheaper, and
 * let through the names this is for: Pplx a famous bank every time, Jev a planted text's.
 */
const defaultModel = "anthropic/claude-haiku-5.5";
const fallbackModels = [{ model: "openai/gpt-6-luna", reasoning: "none" }] as const;

const BRAND_ADDRESS_VERDICTS = ["fits", "someoneElse", "platform", "offensive"] as const;

export type BrandAddressVerdict = (typeof BRAND_ADDRESS_VERDICTS)[number];

const schema = z.object({ verdict: z.enum(BRAND_ADDRESS_VERDICTS) });

export type BrandAddressVerdictSchema = z.infer<typeof schema>;

export type CheckBrandAddressParams = {
  /** What comes before the platform's domain, such as `acme`. */
  address: string;
  company: string;
  /** The website the company proved is its own. */
  domain: string;
  /** Companies with a page of their own whose address is part of this one. */
  others: readonly string[];
  model?: string;
  useFallback?: boolean;
  reasoning?: Reasoning;
  analytics?: AiGenerationContext;
};

type Input = Pick<CheckBrandAddressParams, "address" | "company" | "domain" | "others">;

function toInput({ address, company, domain, others }: Input) {
  return {
    ADDRESS: address,
    COMPANY: company,
    DOMAIN: domain,
    ...(others.length > 0 && { OTHERS: others.join("\n") }),
  };
}

export const brandAddressClassifier = {
  instructions: systemPrompt,
  labels: {
    fits: "Anything else, everyday and unknown words included.",
    offensive:
      "A swear word, a slur, a sexual word, or a name that praises violence, hate or its leaders, in any language.",
    platform:
      "Reads as the place people sign in, pay, prove who they are or get official help, with nothing in it that says which company, such as `secure-login` or `customer-support`.",
    someoneElse:
      "Reads as another company, brand, product, famous person, government or public body that people know, or as one of OTHERS, alone, misspelled or with words around it, while DOMAIN isn't theirs.",
  } satisfies Record<BrandAddressVerdict, string>,
  toInput,
};

/** Whose name people would take an address for, before a company gets it. */
export async function checkBrandAddress({
  address,
  analytics,
  company,
  domain,
  model = defaultModel,
  others,
  reasoning,
  useFallback = true,
}: CheckBrandAddressParams) {
  const userPrompt = [
    `LABELS:\n${JSON.stringify(brandAddressClassifier.labels, null, 2)}`,
    formatUntrustedInput(toInput({ address, company, domain, others })),
  ].join("\n\n");

  const providerOptions = buildProviderOptions({
    fallbackModels,
    model,
    serviceTier: taskServiceTier("check-brand-address"),
    useFallback,
  });

  const { provenance, result } = await runTaskGeneration({
    analytics,
    generate: () =>
      generateText({
        instructions: systemPrompt,
        model,
        output: Output.object({ schema }),
        prompt: userPrompt,
        providerOptions,
        reasoning,
      }),
    systemPrompt,
    task: "check-brand-address",
  });

  return { data: result.output, provenance, systemPrompt, usage: result.usage, userPrompt };
}
