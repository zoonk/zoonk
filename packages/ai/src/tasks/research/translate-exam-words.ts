import "server-only";
import { Output, generateText } from "ai";
import { z } from "zod";
import { formatUntrustedInput } from "../../evaluate/untrusted-input";
import { type AiGenerationContext } from "../../provenance/ai-generation-event";
import { runTaskGeneration } from "../../provenance/run-task-generation";
import { type Reasoning, type ServiceTier, buildProviderOptions } from "../../provider-options";
import { UnusableOutputError } from "../../unusable-output";
import { failFilteredAnswer, failUnfinishedAnswer } from "../_utils/filtered-answer";
import { fillPromptLanguages } from "../_utils/prompt-language";
import { selectPromptVariants } from "../_utils/prompt-variants";
import {
  type ExamWordLine,
  formatExamWordLines,
  readExamWordTranslations,
} from "./exam-word-translations";
import promptTemplate from "./translate-exam-words.prompt.md";

/**
 * On 6 cases run twice (6 Dec 2026), every run of Luna, Haiku 5.5 and Gemini 3.5 Flash Lite passed
 * the code checks. Luna cost the least ($0.31/1k runs, judge 7.57) against Haiku 5.5 ($0.65/1k,
 * 7.54) and Flash Lite ($0.94/1k, 7.39), so the tie goes to it.
 */
const defaultModel = "openai/gpt-6-luna";
const fallbackModels = ["anthropic/claude-haiku-5.5"] as const;

const schema = z.object({ translations: z.array(z.object({ id: z.int(), text: z.string() })) });

export type TranslateExamWordsParams = {
  exam: string;
  /** Texts of this exam that already have their wording, so new ones agree with them. */
  known?: readonly { text: string; translation: string }[];
  /** The app language the candidate reads. */
  language: string;
  lines: readonly ExamWordLine[];
  /** The language a language certificate tests; null for any other exam. */
  testedLanguage?: string | null;
  model?: string;
  reasoning?: Reasoning;
  serviceTier?: ServiceTier;
  useFallback?: boolean;
  analytics?: AiGenerationContext;
};

export type ExamWordTranslations = { words: Record<string, string> };

function buildSystemPrompt({
  language,
  lines,
  testedLanguage,
}: Pick<TranslateExamWordsParams, "language" | "lines" | "testedLanguage">): string {
  return fillPromptLanguages({
    learnerLanguage: language,
    targetLanguage: testedLanguage ?? undefined,
    template: selectPromptVariants({
      template: promptTemplate,
      variants: {
        certificate: Boolean(testedLanguage),
        writtenPart: lines.some(({ kind }) => kind === "writtenPart"),
      },
    }),
  });
}

/**
 * A shared exam's words serve every learner who reads that language, so they're written once.
 * Throws when a line has no usable wording: the caller's step runs again.
 */
export async function translateExamWords({
  analytics,
  exam,
  known = [],
  language,
  lines,
  model = defaultModel,
  reasoning,
  serviceTier,
  testedLanguage = null,
  useFallback = true,
}: TranslateExamWordsParams) {
  const systemPrompt = buildSystemPrompt({ language, lines, testedLanguage });

  const userPrompt = formatUntrustedInput({
    EXAM: exam,
    KNOWN: known.map(({ text, translation }) => `${text} => ${translation}`).join("\n") || "none",
    LINES: formatExamWordLines(lines),
  });

  const providerOptions = buildProviderOptions({ fallbackModels, model, serviceTier, useFallback });

  const { provenance, result } = await runTaskGeneration({
    analytics,
    generate: () =>
      failUnfinishedAnswer(
        generateText({
          instructions: systemPrompt,
          model,
          output: Output.object({ schema }),
          prompt: userPrompt,
          providerOptions,
          reasoning,
        }),
      ),
    libraryInput: true,
    systemPrompt,
    task: "translate-exam-words",
  });

  failFilteredAnswer(result);

  const { problems, words } = readExamWordTranslations({
    language,
    lines,
    output: result.output,
    testedLanguage,
  });

  if (problems.length > 0) {
    throw new UnusableOutputError(
      `An exam's translated words can't be used: ${problems.join("; ")}`,
    );
  }

  const data: ExamWordTranslations = { words };

  return { data, provenance, systemPrompt, usage: result.usage, userPrompt };
}
