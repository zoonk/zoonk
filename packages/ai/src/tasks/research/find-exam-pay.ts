import "server-only";
import { Output, generateText } from "ai";
import { z } from "zod";
import { formatUntrustedInput } from "../../evaluate/untrusted-input";
import { type AiGenerationContext } from "../../provenance/ai-generation-event";
import { runTaskGeneration } from "../../provenance/run-task-generation";
import { type Reasoning, type ServiceTier, buildProviderOptions } from "../../provider-options";
import { failFilteredAnswer, failUnfinishedAnswer } from "../_utils/filtered-answer";
import { EXAM_PAY_PERIODS } from "./exam-pay-periods";
import systemPrompt from "./find-exam-pay.prompt.md";
import { type ResearchDocument, toDocumentParts } from "./research-documents";

/**
 * In its eval at low, Luna and Haiku read every notice right, Luna for less. Flash-Lite took a
 * ceiling and the bottom of a range for the starting pay.
 */
const defaultModel = "openai/gpt-6-luna";
const fallbackModels = ["anthropic/claude-haiku-5.5"] as const;
const defaultReasoning: Reasoning = "low";

// oxlint-disable-next-line eslint/sort-keys -- Structured output follows schema property order: the words are copied before the amount is read from them.
const findingSchema = z.object({
  job: z.number().int(),
  passage: z.string(),
  amount: z.number(),
  currency: z.string(),
  per: z.enum(EXAM_PAY_PERIODS),
});

const schema = z.object({ pay: z.array(findingSchema) });

/** `job` is its number in the list sent, from 1. */
export type ExamPayFinding = z.infer<typeof findingSchema>;

/** What each of an exam's jobs pays someone who starts in it, for the ones its documents say it of. */
export async function findExamPay({
  analytics,
  documents,
  exam,
  jobs,
  model = defaultModel,
  reasoning = defaultReasoning,
  serviceTier,
  useFallback = true,
}: {
  analytics?: AiGenerationContext;
  documents: ResearchDocument[];
  exam: string;
  jobs: readonly string[];
  model?: string;
  reasoning?: Reasoning;
  serviceTier?: ServiceTier;
  useFallback?: boolean;
}) {
  const userPrompt = formatUntrustedInput({
    EXAM: exam,
    JOBS: jobs.map((job, index) => `${index + 1}. ${job}`).join("\n"),
  });

  const { provenance, result } = await runTaskGeneration({
    analytics,
    generate: () =>
      failUnfinishedAnswer(
        generateText({
          instructions: systemPrompt,
          model,
          output: Output.object({ schema }),
          prompt: [
            {
              content: [
                ...toDocumentParts(documents, { wholeText: true }),
                { text: userPrompt, type: "text" },
              ],
              role: "user",
            },
          ],
          providerOptions: buildProviderOptions({
            fallbackModels,
            model,
            serviceTier,
            useFallback,
          }),
          reasoning,
        }),
      ),
    libraryInput: true,
    systemPrompt,
    task: "find-exam-pay",
  });

  failFilteredAnswer(result);

  const data: ExamPayFinding[] = result.output.pay;
  return { data, provenance, systemPrompt, usage: result.usage, userPrompt };
}
