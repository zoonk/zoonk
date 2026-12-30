import "server-only";
import { DEFAULT_LOCALE, getContentLocale } from "@zoonk/utils/locale";
import { z } from "zod";
import { formatUntrustedInput } from "../../evaluate/untrusted-input";
import { type AiGenerationContext } from "../../provenance/ai-generation-event";
import { type Reasoning, taskServiceTier } from "../../provider-options";
import { getRegister } from "../_utils/country-packs";
import { fillPromptLanguages } from "../_utils/prompt-language";
import { runObjectTask } from "../_utils/run-object-task";
import { tidyHeading, tidyLine } from "./drafted-lesson";
import promptTemplate from "./translate-company-lesson.prompt.md";

/**
 * In its eval, Luna, Terra and Sonnet passed every check. Read side by side, Terra named buttons the
 * way each language does ("Abrir Kodi", where Luna wrote "Abre Kodi"), for a fifth of Sonnet's price.
 */
const defaultModel = "openai/gpt-6.1-terra";
const defaultReasoning: Reasoning = "none";
const fallbackModels = ["anthropic/claude-sonnet-5.6"] as const;

export type LessonLine = {
  kind:
    | "alt"
    | "answer"
    | "bar"
    | "button"
    | "goodFor"
    | "line"
    | "name"
    | "question"
    | "reveal"
    | "source"
    | "stopsAt"
    | "title"
    | "unit";
  text: string;
};

const HEADINGS = new Set<LessonLine["kind"]>(["alt", "button", "title"]);

const schema = z.object({ lines: z.array(z.object({ number: z.int(), text: z.string() })) });

type Answer = z.infer<typeof schema>;

export type TranslateCompanyLessonParams = {
  company: string;
  /** The language to write in. */
  language: string;
  /** In the order people read them. */
  lines: readonly LessonLine[];
  /** What the company's page and help say in that language, where the product's own words are. */
  productWords?: string;
  analytics?: AiGenerationContext;
  model?: string;
  reasoning?: Reasoning;
  useFallback?: boolean;
};

const toWritten = ({ lines }: Answer) => new Map(lines.map(({ number, text }) => [number, text]));

/** One text for each line, in the same order. Fails when a line has none. */
export async function translateCompanyLesson({
  analytics,
  company,
  language,
  lines,
  model = defaultModel,
  productWords,
  reasoning = defaultReasoning,
  useFallback = true,
}: TranslateCompanyLessonParams) {
  const systemPrompt = fillPromptLanguages({
    learnerLanguage: language,
    targetLanguage: undefined,
    template: promptTemplate,
  }).replaceAll("{{REGISTER}}", () =>
    getRegister({ locale: getContentLocale(language) ?? DEFAULT_LOCALE, variety: null }),
  );

  const userPrompt = formatUntrustedInput({
    COMPANY: company,
    LINES: lines.map(({ kind, text }, index) => `${index + 1}. [${kind}] ${text}`).join("\n"),
    ...(productWords && { PRODUCT_WORDS: productWords }),
  });

  const { provenance, result } = await runObjectTask({
    analytics,
    assertUsable: (answer) => {
      const written = toWritten(answer);

      if (lines.some((_line, index) => !written.get(index + 1)?.trim())) {
        throw new Error("A line of the lesson has no translation.");
      }
    },
    fallbackModels,
    model,
    reasoning,
    schema,
    serviceTier: taskServiceTier("translate-company-lesson"),
    systemPrompt,
    task: "translate-company-lesson",
    useFallback,
    userPrompt,
  });

  const written = toWritten(result.output);

  return {
    data: {
      lines: lines.map(({ kind }, index) => {
        const text = written.get(index + 1) ?? "";
        return HEADINGS.has(kind) ? tidyHeading(text) : tidyLine(text);
      }),
    },
    provenance,
    systemPrompt,
    usage: result.usage,
    userPrompt,
  };
}
