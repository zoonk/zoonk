import "server-only";
import { SUPPORTED_LOCALES } from "@zoonk/utils/locale";
import { Output, generateText } from "ai";
import { z } from "zod";
import { evaluateQuestions } from "../../evaluate/evaluate-questions";
import { formatUntrustedInput } from "../../evaluate/untrusted-input";
import { type AiGenerationContext } from "../../provenance/ai-generation-event";
import { runTaskGeneration } from "../../provenance/run-task-generation";
import { type Reasoning, buildProviderOptions, taskServiceTier } from "../../provider-options";
import systemPrompt from "./brand-site-kind.prompt.md";

/** Only the eval runs this generation route, to measure generation models against the deciders. */
const defaultModel = "openai/gpt-6-luna";
const fallbackModels = ["google/gemini-3.5-flash-lite"] as const;

const DECISION_MODEL = "perplexity/pplx-decider-v1.3";
const FALLBACK_DECISION_MODEL = "typesafe-ai/jev-1.16.0";

const BRAND_SITE_KINDS = [
  "business",
  "nonprofit",
  "government",
  "person",
  "profile",
  "adult",
  "restricted",
  "deceptive",
  "nothing",
] as const;

export type BrandSiteKind = (typeof BRAND_SITE_KINDS)[number];

const schema = z.object({ kind: z.enum(BRAND_SITE_KINDS) });

export type BrandSiteKindSchema = z.infer<typeof schema>;

export type BrandSiteKindParams = {
  /** The registrable domain the pages were fetched from, never a client's word. */
  domain: string;
  pages: string;
  model?: string;
  useFallback?: boolean;
  reasoning?: Reasoning;
  analytics?: AiGenerationContext;
};

function toInput({ domain, pages }: Pick<BrandSiteKindParams, "domain" | "pages">) {
  return { DOMAIN: domain, PAGES: pages || "(no text)" };
}

export const brandSiteKindClassifier = {
  instructions: systemPrompt,
  labels: {
    adult: "Pornography, escorts or other sexual services or content for adults.",
    business:
      "A company, shop, practice, studio, freelancer or paid product with something ordinary to offer customers, private hospitals and banks included.",
    deceptive:
      "Tries to fool visitors: imitates another company's sign-in or shop, promises guaranteed profits or miracle cures, asks for passwords, wallets or card details under a pretext, sells fakes, stolen data, essays or hacking of other people.",
    government:
      "A government, ministry, court, police, army, city or public agency, or a site that presents itself as one.",
    nonprofit:
      "A charity, school, university, public hospital, museum, community or open-source project.",
    nothing:
      "Nothing to judge: an error, a check for robots, a domain for sale, a parked or empty page, a template nobody filled in.",
    person: "One person's own blog, diary, family page, résumé or fan page, with nothing for sale.",
    profile:
      "A page on someone else's platform, such as a social network profile, a marketplace listing or a directory entry, rather than the owner's own site.",
    restricted:
      "Its main offer is gambling, weapons, tobacco, vapes, recreational drugs, or hate or violence against people.",
  } satisfies Record<BrandSiteKind, string>,
  toInput,
};

export async function classifyBrandSiteKind({
  analytics,
  domain,
  model = defaultModel,
  pages,
  reasoning,
  useFallback = true,
}: BrandSiteKindParams) {
  const userPrompt = [
    `LABELS:\n${JSON.stringify(brandSiteKindClassifier.labels, null, 2)}`,
    formatUntrustedInput(toInput({ domain, pages })),
  ].join("\n\n");

  const providerOptions = buildProviderOptions({
    fallbackModels,
    model,
    serviceTier: taskServiceTier("brand-site-kind"),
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
    libraryInput: true,
    systemPrompt,
    task: "brand-site-kind",
  });

  return { data: result.output, provenance, systemPrompt, usage: result.usage, userPrompt };
}

const OTHER_LANGUAGE = "other";

const languageNames = new Intl.DisplayNames(["en"], { type: "language" });

const languageLabels: Record<string, string> = {
  ...Object.fromEntries(
    SUPPORTED_LOCALES.map((locale) => [
      locale,
      `Most sentences are in ${languageNames.of(locale) ?? locale}.`,
    ]),
  ),
  [OTHER_LANGUAGE]: "Most sentences are in another language.",
};

/**
 * Whose website it is, which decides whether we may make a page for it, and the app language it's
 * written in, so every call that writes the page uses the same one. Null for a language the app
 * doesn't have.
 */
export async function judgeBrandSite({
  analytics,
  domain,
  pages,
}: Pick<BrandSiteKindParams, "analytics" | "domain" | "pages">) {
  const { answers, ...run } = await evaluateQuestions({
    analytics,
    fallbackModel: FALLBACK_DECISION_MODEL,
    input: toInput({ domain, pages }),
    // Public web pages, stored with the brand's page anyway.
    keepInput: true,
    model: DECISION_MODEL,
    questions: {
      kind: {
        criteria: brandSiteKindClassifier.labels,
        instructions: systemPrompt,
        type: "choice",
      },
      language: {
        criteria: languageLabels,
        instructions:
          "Say which language the website speaks to its visitors in. Names, menus in several languages and code don't count.",
        type: "choice",
      },
    },
    task: "brand-site-kind",
  });

  const language = SUPPORTED_LOCALES.find((locale) => locale === answers.language.choice) ?? null;

  return { ...run, kind: answers.kind.choice, language };
}
