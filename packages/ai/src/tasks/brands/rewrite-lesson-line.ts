import "server-only";
import { Output, generateText } from "ai";
import { z } from "zod";
import { formatUntrustedInput } from "../../evaluate/untrusted-input";
import { type AiGenerationContext } from "../../provenance/ai-generation-event";
import { runTaskGeneration } from "../../provenance/run-task-generation";
import { type Reasoning, buildProviderOptions, taskServiceTier } from "../../provider-options";
import { failFilteredAnswer, failUnfinishedAnswer } from "../_utils/filtered-answer";
import { fillPromptLanguages } from "../_utils/prompt-language";
import promptTemplate from "./rewrite-lesson-line.prompt.md";

/**
 * Everyone who takes the lesson reads the line, and someone waits for it. On 15 cases, Sonnet and
 * Terra passed every run and answered in under two seconds at p95. Haiku and Luna, at a tenth of the
 * price, missed 2 and 1 of 45 and padded lines, which costs the person another try.
 */
const defaultModel = "anthropic/claude-sonnet-5.6";
const defaultReasoning: Reasoning = "none";
const fallbackModels = ["openai/gpt-6.1-terra"] as const;

const REQUEST_TAG = /<\s*\/?\s*request/giu;

const schema = z.object({ fits: z.boolean(), text: z.string() });

export type LineRewrite = z.infer<typeof schema>;

export type RewriteLessonLineParams = {
  language: string;
  lesson: string;
  line: string;
  /** What the person said to change, in any language. */
  request: string;
  role: "rightAnswer" | "text" | "title" | "wrongAnswer";
  /** Everything the screen says, the line included. */
  screen: string;
  model?: string;
  reasoning?: Reasoning;
  useFallback?: boolean;
  analytics?: AiGenerationContext;
};

const ROLES = {
  rightAnswer: "a right answer",
  text: "text",
  title: "a title",
  wrongAnswer: "a wrong answer",
} as const;

/** Models wrap a rewritten line in quotes, or join two sentences with a dash, whatever they're told. */
function repair({ line, rewrite }: { line: string; rewrite: LineRewrite }): LineRewrite {
  const text = rewrite.text.trim().replaceAll(/\s*—\s*/gu, ", ");
  const quoted = /^["“](?<inside>[^"“”]+)["”]$/u.exec(text)?.groups?.inside;
  const isQuoted = quoted !== undefined && !/^["“]/u.test(line);
  const written = isQuoted ? quoted : text;

  return rewrite.fits && written !== ""
    ? { fits: true, text: written }
    : { fits: false, text: line };
}

/** The person's own request sits outside what the lesson says, which is never a request. */
function formatPrompt({
  lesson,
  line,
  request,
  role,
  screen,
}: Pick<RewriteLessonLineParams, "lesson" | "line" | "request" | "role" | "screen">): string {
  return [
    formatUntrustedInput({ LESSON: lesson, LINE: line, SCREEN: screen }),
    `ROLE: ${ROLES[role]}`,
    `<request>\n${request.replaceAll(REQUEST_TAG, (match) => `&lt;${match.slice(1)}`)}\n</request>`,
    "Write LINE again as REQUEST, the text inside <request>, asks.",
  ].join("\n\n");
}

export async function rewriteLessonLine({
  analytics,
  language,
  model = defaultModel,
  reasoning = defaultReasoning,
  useFallback = true,
  ...input
}: RewriteLessonLineParams) {
  const systemPrompt = fillPromptLanguages({
    learnerLanguage: language,
    targetLanguage: undefined,
    template: promptTemplate,
  });

  const userPrompt = formatPrompt(input);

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
            serviceTier: taskServiceTier("rewrite-lesson-line"),
            useFallback,
          }),
          reasoning,
        }),
      ),
    systemPrompt,
    task: "rewrite-lesson-line",
  });

  failFilteredAnswer(result);

  return {
    data: repair({ line: input.line, rewrite: result.output }),
    provenance,
    systemPrompt,
    usage: result.usage,
    userPrompt,
  };
}
