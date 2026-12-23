import "server-only";
import { normalizeString } from "@zoonk/utils/string";
import { toPlainLine } from "@zoonk/utils/text-repairs";
import { Output, generateText } from "ai";
import { z } from "zod";
import { formatUntrustedInput } from "../../evaluate/untrusted-input";
import { type AiGenerationContext } from "../../provenance/ai-generation-event";
import { runTaskGeneration } from "../../provenance/run-task-generation";
import { type Reasoning, buildProviderOptions, taskServiceTier } from "../../provider-options";
import { failFilteredAnswer, failUnfinishedAnswer } from "../_utils/filtered-answer";
import { fitOptions } from "../_utils/fit-options";
import { fillPromptLanguages } from "../_utils/prompt-language";
import { type QuickExplanation, quickCheckSchema } from "../explain/quick-explanation";
import { MAX_CHECK_OPTIONS } from "../lesson-writer/written-lesson-schema";
import promptTemplate from "./write-first-stop-practice.prompt.md";

const defaultModel = "openai/gpt-6-luna";
const defaultReasoning: Reasoning = "none";
const fallbackModels = ["anthropic/claude-haiku-5.5"] as const;

const schema = z.object({ questions: z.array(quickCheckSchema), title: z.string() });

type PracticeQuestion = z.infer<typeof quickCheckSchema>;

export type FirstStopPractice = z.infer<typeof schema>;

export type WriteFirstStopPracticeParams = {
  explanation: Pick<QuickExplanation, "recap" | "screens" | "title">;
  language: string;
  model?: string;
  reasoning?: Reasoning;
  useFallback?: boolean;
  analytics?: AiGenerationContext;
};

/** A question nobody can answer fairly is dropped: the others still make a practice. */
function isFair({ options, question }: PracticeQuestion): boolean {
  const texts = options.map((option) => normalizeString(option.text));

  return (
    question !== "" &&
    options.filter((option) => option.isCorrect).length === 1 &&
    options.every((option) => option.text !== "" && option.feedback !== "") &&
    new Set(texts).size === texts.length
  );
}

function repair({ questions, title }: FirstStopPractice): FirstStopPractice {
  return {
    questions: questions
      .map(({ options, question }) => ({
        options: fitOptions(options, MAX_CHECK_OPTIONS).map((option) => ({
          feedback: toPlainLine(option.feedback),
          isCorrect: option.isCorrect,
          text: toPlainLine(option.text),
        })),
        question: toPlainLine(question),
      }))
      .filter((question) => isFair(question)),
    title: toPlainLine(title),
  };
}

function formatExplanation({ recap, screens, title }: WriteFirstStopPracticeParams["explanation"]) {
  return [
    title,
    ...screens.map((screen) => `${screen.title}\n${screen.text}`),
    recap.map((idea) => `- ${idea}`).join("\n"),
  ].join("\n\n");
}

export async function writeFirstStopPractice({
  analytics,
  explanation,
  language,
  model = defaultModel,
  reasoning = defaultReasoning,
  useFallback = true,
}: WriteFirstStopPracticeParams) {
  const systemPrompt = fillPromptLanguages({
    learnerLanguage: language,
    targetLanguage: undefined,
    template: promptTemplate,
  });

  const userPrompt = formatUntrustedInput({ EXPLANATION: formatExplanation(explanation) });

  const { provenance, result } = await runTaskGeneration({
    analytics,
    generate: () =>
      failUnfinishedAnswer(
        generateText({
          instructions: systemPrompt,
          model,
          output: Output.object({ schema }),
          prompt: userPrompt,
          providerOptions: buildProviderOptions({
            fallbackModels,
            model,
            serviceTier: taskServiceTier("write-first-stop-practice"),
            useFallback,
          }),
          reasoning,
        }),
      ),
    systemPrompt,
    task: "write-first-stop-practice",
  });

  failFilteredAnswer(result);

  return { data: repair(result.output), provenance, systemPrompt, usage: result.usage, userPrompt };
}
