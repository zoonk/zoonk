import "server-only";
import { DEFAULT_LOCALE, getContentLocale } from "@zoonk/utils/locale";
import { toPlainLine } from "@zoonk/utils/text-repairs";
import { z } from "zod";
import { formatUntrustedInput } from "../../evaluate/untrusted-input";
import { type AiGenerationContext } from "../../provenance/ai-generation-event";
import { type Reasoning, taskServiceTier } from "../../provider-options";
import { getRegister } from "../_utils/country-packs";
import { draftAgainWhenFlawed } from "../_utils/draft-again";
import { getPromptLanguageName } from "../_utils/prompt-language";
import { runObjectTask } from "../_utils/run-object-task";
import promptTemplate from "./describe-product.prompt.md";
import { countLinesInAnotherScript } from "./page-script";

/**
 * Read side by side on 10 real products in 8 languages (28 Dec 2026): Sonnet kept to the pages in
 * plain words. Haiku passed the code checks but said things the pages don't, such as gear a camping
 * plan never lists; Terra found half the uses and left topics without one.
 */
const defaultModel = "anthropic/claude-sonnet-5.6";
const defaultReasoning: Reasoning = "low";
const fallbackModels = [{ model: "openai/gpt-6.1-terra", reasoning: "none" }] as const;

/** What the prompt asks for at most. */
const MAX_USES = 6;

const CLOSING_MARK = /[\s.。…!！]+$/u;

function byLanguage<T extends z.ZodType>({
  languages,
  schema,
}: {
  languages: readonly string[];
  schema: T;
}) {
  return z.object(Object.fromEntries(languages.map((language) => [language, schema])));
}

/* oxlint-disable sort-keys -- Models write fields in this order, and each builds on the ones before. */
function buildSchema(languages: readonly string[]) {
  const use = z.object({ title: z.string(), line: z.string() });
  const product = z.object({ line: z.string(), about: z.string() });

  return z.object({
    uses: z.array(
      z.object({
        quote: z.string(),
        topic: z.int().nullable(),
        words: byLanguage({ languages, schema: use }),
      }),
    ),
    words: byLanguage({ languages, schema: product }),
  });
}
/* oxlint-enable sort-keys */

type Draft = z.infer<ReturnType<typeof buildSchema>>;

type ProductUse = {
  quote: string;
  /** Its place in `topics`, or null when no course teaches it. */
  topic: number | null;
  words: Record<string, { line: string; title: string }>;
};

export type ProductDescription = {
  uses: ProductUse[];
  words: Record<string, { about: string; line: string }>;
};

export type DescribeProductParams = {
  company: string;
  /** The app languages the page is written in. */
  languages: readonly string[];
  /** The names of the company's other products, which have pages of their own. */
  others: readonly string[];
  /** What the company publishes, as text: the only source about the product. */
  pages: string;
  product: { line: string | null; name: string };
  /** The page's topics that hold a course about this product. */
  topics: readonly { courses: readonly string[]; name: string }[];
  model?: string;
  reasoning?: Reasoning;
  useFallback?: boolean;
  analytics?: AiGenerationContext;
};

function mapWords<From, To>(
  words: Record<string, From>,
  toWords: (from: From) => To,
): Record<string, To> {
  return Object.fromEntries(
    Object.entries(words).map(([language, from]) => [language, toWords(from)]),
  );
}

/** A topic's courses stand beside one use, so a second one that names it has none. */
function toDescription({
  draft,
  topics,
}: {
  draft: Draft;
  topics: DescribeProductParams["topics"];
}): ProductDescription {
  const uses = draft.uses.slice(0, MAX_USES);

  return {
    uses: uses.map(({ quote, topic, words }, index) => ({
      quote,
      topic:
        topic !== null &&
        topics[topic - 1] &&
        uses.findIndex((other) => other.topic === topic) === index
          ? topic - 1
          : null,
      words: mapWords(words, ({ line, title }) => ({
        line: toPlainLine(line),
        title: toPlainLine(title).replace(CLOSING_MARK, ""),
      })),
    })),
    words: mapWords(draft.words, ({ about, line }) => ({
      about: toPlainLine(about),
      line: toPlainLine(line),
    })),
  };
}

function countProblems({ uses, words }: ProductDescription): number {
  return Object.entries(words).reduce((sum, [language, { about, line }]) => {
    const lines = [about, line, ...uses.flatMap((use) => Object.values(use.words[language] ?? {}))];

    return (
      sum +
      lines.filter((text) => text === "").length +
      countLinesInAnotherScript({ language, lines })
    );
  }, 0);
}

function describeRegisters(languages: readonly string[]): string {
  return languages
    .map(
      (language) =>
        `- ${language}: ${getRegister({ locale: getContentLocale(language) ?? DEFAULT_LOCALE, variety: null })}`,
    )
    .join("\n");
}

async function draftDescription({
  analytics,
  company,
  languages,
  model = defaultModel,
  others,
  pages,
  product,
  reasoning = defaultReasoning,
  topics,
  useFallback = true,
}: DescribeProductParams) {
  const names = languages.map((language) => `${language} (${getPromptLanguageName({ language })})`);

  const systemPrompt = promptTemplate
    .replaceAll("{{LANGUAGES}}", () => names.join(", "))
    .replaceAll("{{REGISTERS}}", () => describeRegisters(languages));

  const userPrompt = formatUntrustedInput({
    COMPANY: company,
    OTHERS: others.map((name) => `- ${name}`).join("\n") || "There are none.",
    PAGES: pages,
    PRODUCT: [product.name, product.line].filter(Boolean).join(": "),
    TOPICS:
      topics
        .map(({ courses, name }, index) =>
          [`${index + 1}. ${name}`, ...courses.map((title) => `   - ${title}`)].join("\n"),
        )
        .join("\n") || "There are none.",
  });

  const { provenance, result } = await runObjectTask({
    analytics,
    fallbackModels,
    libraryInput: true,
    model,
    reasoning,
    schema: buildSchema(languages),
    serviceTier: taskServiceTier("describe-product"),
    systemPrompt,
    task: "describe-product",
    useFallback,
    userPrompt,
  });

  return {
    data: toDescription({ draft: result.output, topics }),
    provenance,
    systemPrompt,
    usage: result.usage,
    userPrompt,
  };
}

/** What a product is and what people do with it. Each use is a claim until core finds its quote on the pages. */
export function describeProduct(params: DescribeProductParams) {
  return draftAgainWhenFlawed({
    countProblems: ({ data }: Awaited<ReturnType<typeof draftDescription>>) => countProblems(data),
    draft: () => draftDescription(params),
  });
}
