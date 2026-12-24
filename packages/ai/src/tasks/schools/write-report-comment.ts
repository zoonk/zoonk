import "server-only";
import { Output, generateText } from "ai";
import { formatUntrustedInput } from "../../evaluate/untrusted-input";
import { type AiGenerationContext } from "../../provenance/ai-generation-event";
import { runTaskGeneration } from "../../provenance/run-task-generation";
import { type Reasoning, buildProviderOptions, taskServiceTier } from "../../provider-options";
import { failUnfinishedAnswer } from "../_utils/filtered-answer";
import { fillPromptLanguages } from "../_utils/prompt-language";
import { type ReportCommentFact, hideNames, reportCommentSchema } from "./report-comment-checks";
import template from "./write-report-comment.prompt.md";

/** No comparison has run on its own cases yet, so it starts from a model that writes well in every language. */
const defaultModel = "anthropic/claude-sonnet-5.6";
const fallbackModels = ["openai/gpt-6-luna"] as const;

export type WriteReportCommentParams = {
  /** Null where the place doesn't say how old a grade is. */
  age: number | null;
  analytics?: AiGenerationContext;
  /** A draft the teacher asked to have written again. */
  earlier: string | null;
  facts: ReportCommentFact[];
  language: string;
  model?: string;
  /** The student's names, taken out of the facts before anything is sent. */
  names: string[];
  reasoning?: Reasoning;
  useFallback?: boolean;
};

/**
 * A first draft of one report comment, from the facts of one student's term and nothing else. No name is
 * sent, and `toReportComment` leaves out what no fact backs before a teacher sees it.
 */
export async function writeReportComment({
  age,
  analytics,
  earlier,
  facts,
  language,
  model = defaultModel,
  names,
  reasoning = "none",
  useFallback = true,
}: WriteReportCommentParams) {
  const systemPrompt = fillPromptLanguages({
    learnerLanguage: language,
    targetLanguage: undefined,
    template,
  });

  const userPrompt = formatUntrustedInput({
    ...(age !== null && { AGE: String(age) }),
    ...(earlier && { EARLIER: hideNames({ names, text: earlier }) }),
    FACTS: hideNames({ names, text: JSON.stringify(facts, null, 1) }),
  });

  const { provenance, result } = await runTaskGeneration({
    analytics,
    generate: () =>
      failUnfinishedAnswer(
        generateText({
          instructions: systemPrompt,
          model,
          output: Output.object({ schema: reportCommentSchema }),
          prompt: userPrompt,
          providerOptions: buildProviderOptions({
            fallbackModels,
            model,
            serviceTier: taskServiceTier("write-report-comment"),
            useFallback,
          }),
          reasoning,
        }),
      ),
    systemPrompt,
    task: "write-report-comment",
  });

  return { data: result.output, provenance, systemPrompt, usage: result.usage, userPrompt };
}
