import "server-only";
import { Output, generateText } from "ai";
import { type z } from "zod";
import { type AiGenerationContext } from "../../provenance/ai-generation-event";
import { runTaskGeneration } from "../../provenance/run-task-generation";
import { type Reasoning, buildProviderOptions, taskServiceTier } from "../../provider-options";
import { type TASK_WAITS } from "../../task-waits";
import { failUnfinishedAnswer } from "../_utils/filtered-answer";
import { fillPromptLanguages } from "../_utils/prompt-language";
import { selectPromptVariants } from "../_utils/prompt-variants";
import { type ContentStage, fillStageRules } from "../_utils/stage";

/** What every caller of a schools task may choose. */
export type SchoolTaskOptions = {
  analytics?: AiGenerationContext;
  language: string;
  model?: string;
  reasoning?: Reasoning;
  /** The age of the students. */
  stage: ContentStage;
  useFallback?: boolean;
};

type SchoolTask<Data> = Omit<SchoolTaskOptions, "stage"> & {
  /** The model that runs it, then the ones that take over when it can't. */
  chain: readonly [string, ...string[]];
  /** False when the prompt has something a teacher typed, which no provider may train on. */
  isShared?: boolean;
  minutes?: number;
  schema: z.ZodType<Data>;
  /** Null for students old enough to read what adults do. */
  stage: ContentStage | null;
  task: keyof typeof TASK_WAITS;
  template: string;
  userPrompt: string;
  variants?: Record<string, boolean>;
};

/**
 * One call about school content. Its prompt holds official texts, what we wrote and what a teacher
 * asked for, never anything about a student.
 */
export async function runSchoolTask<Data>({
  analytics,
  chain: [defaultModel, ...fallbackModels],
  isShared = true,
  language,
  minutes,
  model = defaultModel,
  reasoning,
  schema,
  stage,
  task,
  template,
  useFallback = true,
  userPrompt,
  variants = {},
}: SchoolTask<Data>) {
  const systemPrompt = fillPromptLanguages({
    learnerLanguage: language,
    targetLanguage: undefined,
    template: fillStageRules({
      stage,
      template: selectPromptVariants({
        template,
        variants: { ...variants, children: stage === "children", stage: stage !== null },
      }),
    }),
  }).replaceAll("{{CLASS_MINUTES}}", String(minutes));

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
            serviceTier: taskServiceTier(task),
            useFallback,
          }),
          reasoning,
        }),
      ),
    libraryInput: isShared,
    systemPrompt,
    task,
  });

  return { data: result.output, provenance, systemPrompt, usage: result.usage, userPrompt };
}
