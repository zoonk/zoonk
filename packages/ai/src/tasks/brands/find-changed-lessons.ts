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
import promptTemplate from "./find-changed-lessons.prompt.md";

const defaultModel = "openai/gpt-6-luna";
const fallbackModels = ["anthropic/claude-haiku-5.5"] as const;

const schema = z.object({ changed: z.array(z.object({ lesson: z.int(), reason: z.string() })) });

export type ChangedLesson = { lesson: number; reason: string };

export type FindChangedLessonsParams = {
  /** The page's changed lines, each after `- ` or `+ `. */
  changes: string;
  /** What the people who decide read. */
  language: string;
  /** Numbered from 1 in this order. */
  lessons: readonly {
    canDo: string | null;
    ideas: readonly string[];
    text: string;
    title: string;
  }[];
  page: string;
  model?: string;
  reasoning?: Reasoning;
  useFallback?: boolean;
  analytics?: AiGenerationContext;
};

function formatLessons(lessons: FindChangedLessonsParams["lessons"]): string {
  return lessons
    .map(({ canDo, ideas, text, title }, index) =>
      [
        `${index + 1}. ${title}`,
        canDo && `   Can do: ${canDo}`,
        ideas.length > 0 && `   Ideas: ${ideas.join("; ")}`,
        `   Words: ${text}`,
      ]
        .filter(Boolean)
        .join("\n"),
    )
    .join("\n\n");
}

/** Keeps lessons that exist, each once. */
function keepKnown({
  changed,
  lessonCount,
}: {
  changed: readonly ChangedLesson[];
  lessonCount: number;
}): ChangedLesson[] {
  return changed
    .filter(({ lesson }) => lesson >= 1 && lesson <= lessonCount)
    .filter(
      ({ lesson }, index, known) => known.findIndex((other) => other.lesson === lesson) === index,
    )
    .map(({ lesson, reason }) => ({ lesson, reason: toPlainLine(reason) }));
}

export async function findChangedLessons({
  analytics,
  changes,
  language,
  lessons,
  model = defaultModel,
  page,
  reasoning,
  useFallback = true,
}: FindChangedLessonsParams) {
  const systemPrompt = fillPromptLanguages({
    learnerLanguage: language,
    targetLanguage: undefined,
    template: promptTemplate,
  });

  const userPrompt = formatUntrustedInput({
    CHANGES: changes,
    LESSONS: formatLessons(lessons),
    PAGE: page,
  });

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
            serviceTier: taskServiceTier("find-changed-lessons"),
            useFallback,
          }),
          reasoning,
        }),
      ),
    libraryInput: true,
    systemPrompt,
    task: "find-changed-lessons",
  });

  failFilteredAnswer(result);

  return {
    data: { changed: keepKnown({ changed: result.output.changed, lessonCount: lessons.length }) },
    provenance,
    systemPrompt,
    usage: result.usage,
    userPrompt,
  };
}
