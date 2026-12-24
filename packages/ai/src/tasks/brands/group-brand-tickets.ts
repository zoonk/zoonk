import "server-only";
import { toPlainLine } from "@zoonk/utils/text-repairs";
import { Output, generateText } from "ai";
import { z } from "zod";
import { formatUntrustedInput } from "../../evaluate/untrusted-input";
import { type AiGenerationContext } from "../../provenance/ai-generation-event";
import { runTaskGeneration } from "../../provenance/run-task-generation";
import { type Reasoning, buildProviderOptions, taskServiceTier } from "../../provider-options";
import { failFilteredAnswer, failUnfinishedAnswer } from "../_utils/filtered-answer";
import { fillPromptLanguages } from "../_utils/prompt-language";
import { fillPageWords } from "./company-box-label";
import promptTemplate from "./group-brand-tickets.prompt.md";

const defaultModel = "anthropic/claude-haiku-5.5";
const defaultReasoning: Reasoning = "none";
const fallbackModels = ["openai/gpt-6-luna"] as const;

export const ticketGroupsSchema = z.object({
  groups: z.array(
    z.object({ existing: z.int().nullable(), tickets: z.array(z.int()), title: z.string() }),
  ),
});
export type TicketGroups = z.infer<typeof ticketGroupsSchema>;
export type TicketInput = {
  existing: string[];
  tickets: string[];
  language: string;
  model?: string;
  reasoning?: Reasoning;
  useFallback?: boolean;
  analytics?: AiGenerationContext;
};
function usableGroups({
  data,
  existing,
  tickets,
}: Pick<TicketInput, "existing" | "tickets"> & { data: TicketGroups }) {
  const seen = new Set<number>();
  const groups = [];

  for (const group of data.groups) {
    const title = group.existing === null ? toPlainLine(group.title) : existing[group.existing];

    if (title && !/[@#]|\d{4}|https?:|www\./iu.test(title)) {
      const indices = [...new Set(group.tickets)].filter(
        (index) => tickets[index] && !seen.has(index),
      );

      for (const index of indices) {
        seen.add(index);
      }

      if (indices.length > 0) {
        groups.push({ existing: group.existing, tickets: indices, title });
      }
    }
  }

  return { groups };
}

export async function groupBrandTickets({
  analytics,
  existing,
  language,
  model = defaultModel,
  tickets,
  reasoning = defaultReasoning,
  useFallback = true,
}: TicketInput) {
  const systemPrompt = fillPageWords({
    language,
    prompt: fillPromptLanguages({
      learnerLanguage: language,
      targetLanguage: language,
      template: promptTemplate,
    }),
  });

  const userPrompt = formatUntrustedInput({
    existing: JSON.stringify(existing),
    tickets: JSON.stringify(tickets),
  });

  const providerOptions = buildProviderOptions({
    fallbackModels,
    model,
    serviceTier: taskServiceTier("group-brand-tickets"),
    useFallback,
  });

  const { provenance, result } = await runTaskGeneration({
    analytics,
    generate: () =>
      failUnfinishedAnswer(
        generateText({
          instructions: systemPrompt,
          model,
          output: Output.object({ schema: ticketGroupsSchema }),
          prompt: userPrompt,
          providerOptions,
          reasoning,
        }),
      ),
    libraryInput: false,
    systemPrompt,
    task: "group-brand-tickets",
  });

  failFilteredAnswer(result);

  return {
    data: usableGroups({ data: result.output, existing, tickets }),
    provenance,
    systemPrompt,
    usage: result.usage,
    userPrompt,
  };
}
