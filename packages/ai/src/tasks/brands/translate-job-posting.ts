import "server-only";
import { z } from "zod";
import { formatUntrustedInput } from "../../evaluate/untrusted-input";
import { type AiGenerationContext } from "../../provenance/ai-generation-event";
import { type Reasoning, taskServiceTier } from "../../provider-options";
import { draftAgainWhenFlawed } from "../_utils/draft-again";
import { fillPromptLanguages } from "../_utils/prompt-language";
import { runObjectTask } from "../_utils/run-object-task";
import { fillPageWords } from "./company-box-label";
import { countLinesInAnotherScript } from "./page-script";
import promptTemplate from "./translate-job-posting.prompt.md";

const defaultModel = "openai/gpt-6-luna";
const defaultReasoning: Reasoning = "none";
const fallbackModels = ["anthropic/claude-haiku-5.5"] as const;

const schema = z.object({ lines: z.array(z.object({ number: z.int(), text: z.string() })) });

export type TranslateJobPostingParams = {
  company: string;
  job: string;
  /** The app language to write in. */
  language: string;
  /** In the posting's order. */
  lines: readonly { section: string; text: string }[];
  model?: string;
  reasoning?: Reasoning;
  useFallback?: boolean;
  analytics?: AiGenerationContext;
};

function squash(text: string): string {
  return text.replaceAll(/\s+/gu, " ").trim();
}

async function draftLines({
  analytics,
  company,
  job,
  language,
  lines,
  model = defaultModel,
  reasoning = defaultReasoning,
  useFallback = true,
}: TranslateJobPostingParams) {
  const systemPrompt = fillPageWords({
    language,
    prompt: fillPromptLanguages({
      learnerLanguage: language,
      targetLanguage: undefined,
      template: promptTemplate,
    }),
  });

  const userPrompt = formatUntrustedInput({
    COMPANY: company,
    JOB: job,
    LINES: lines
      .map(({ section, text }, index) => `${index + 1}. [${section}] ${squash(text)}`)
      .join("\n"),
  });

  const { provenance, result } = await runObjectTask({
    analytics,
    fallbackModels,
    libraryInput: true,
    model,
    reasoning,
    schema,
    serviceTier: taskServiceTier("translate-job-posting"),
    systemPrompt,
    task: "translate-job-posting",
    useFallback,
    userPrompt,
  });

  const written = new Map(result.output.lines.map(({ number, text }) => [number, text]));

  return {
    data: { lines: lines.map((_line, index) => squash(written.get(index + 1) ?? "")) },
    provenance,
    systemPrompt,
    usage: result.usage,
    userPrompt,
  };
}

/** One text for each line, in the same order. Fails when a line has none. */
export async function translateJobPosting(params: TranslateJobPostingParams) {
  const written = await draftAgainWhenFlawed({
    countProblems: ({ data: { lines } }: Awaited<ReturnType<typeof draftLines>>) =>
      lines.filter((line) => line === "").length +
      countLinesInAnotherScript({ language: params.language, lines }),
    draft: () => draftLines(params),
  });

  if (written.data.lines.includes("")) {
    throw new Error("A line of the posting has no translation.");
  }

  return written;
}
