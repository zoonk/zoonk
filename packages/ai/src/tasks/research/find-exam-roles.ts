import "server-only";
import { Output, generateText } from "ai";
import { z } from "zod";
import { formatUntrustedInput } from "../../evaluate/untrusted-input";
import { type AiGenerationContext } from "../../provenance/ai-generation-event";
import { runTaskGeneration } from "../../provenance/run-task-generation";
import { type Reasoning, type ServiceTier, buildProviderOptions } from "../../provider-options";
import { failFilteredAnswer, failUnfinishedAnswer } from "../_utils/filtered-answer";
import systemPrompt from "./find-exam-roles.prompt.md";
import { type ResearchDocument, toDocumentParts } from "./research-documents";

/**
 * In its eval, Luna was wrong once, on a job a law had renamed, for a fraction of any other's price.
 * Haiku was only ever wrong by refusing a role, which the confirming model then checks.
 */
const defaultModel = "openai/gpt-6-luna";
const fallbackModels = ["anthropic/claude-haiku-5.5"] as const;

/**
 * The cheapest model that knew the renamed job, which Luna, Haiku, Flash and Terra all refused. Opus
 * and Astra knew it too. Opus goes first: Astra costs four times as much while a learner waits.
 */
const confirmingModel = "anthropic/claude-sonnet-5.6";
const confirmingFallbackModels = ["anthropic/claude-opus-5.6", "openai/gpt-6.3-astra"] as const;

const defaultReasoning: Reasoning = "low";
const TIMEOUT_MS = 120_000;

// oxlint-disable-next-line eslint/sort-keys -- Structured output follows schema property order: the notice's roles are listed before one is matched to the learner's.
const schema = z.object({ roles: z.array(z.string()), asked: z.array(z.string()) });

/**
 * `asked`: what the documents call the role asked for, empty when they don't have it. Some of `roles`
 * (a job asked for alone has each of its specialties), a group of them, or a phase of the exam.
 * `roles` has only jobs when no role was asked for: none for an exam that fills none.
 */
export type ExamRoles = z.infer<typeof schema>;

/**
 * Its own read, before the exam's: that one reads for whatever role it's asked for, the closest one
 * when the documents don't have it, and costs many times this. Until this finds it, the role can be
 * the learner's own words, so it isn't `libraryInput`.
 */
export async function findExamRoles({
  analytics,
  confirm = false,
  documents,
  exam,
  model = confirm ? confirmingModel : defaultModel,
  reasoning = defaultReasoning,
  role,
  serviceTier,
  useFallback = true,
}: {
  analytics?: AiGenerationContext;
  /** Asks a model that knows more, before a notice is refused for not having the role. */
  confirm?: boolean;
  documents: ResearchDocument[];
  exam: string;
  model?: string;
  reasoning?: Reasoning;
  role: string | null;
  serviceTier?: ServiceTier;
  useFallback?: boolean;
}) {
  const userPrompt = formatUntrustedInput({ EXAM: exam, ...(role && { ROLE: role }) });

  const providerOptions = buildProviderOptions({
    fallbackModels: confirm ? confirmingFallbackModels : fallbackModels,
    model,
    serviceTier,
    useFallback,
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
          providerOptions,
          reasoning,
          timeout: { totalMs: TIMEOUT_MS },
        }),
      ),
    systemPrompt,
    task: "find-exam-roles",
  });

  failFilteredAnswer(result);

  const data: ExamRoles = result.output;
  return { data, provenance, systemPrompt, usage: result.usage, userPrompt };
}
