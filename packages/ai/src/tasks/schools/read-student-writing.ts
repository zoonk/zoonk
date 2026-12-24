import "server-only";
import { Output, generateText } from "ai";
import { z } from "zod";
import { formatUntrustedInput } from "../../evaluate/untrusted-input";
import { type AiGenerationContext } from "../../provenance/ai-generation-event";
import { runTaskGeneration } from "../../provenance/run-task-generation";
import { type Reasoning, buildProviderOptions, taskServiceTier } from "../../provider-options";
import { failUnfinishedAnswer } from "../_utils/filtered-answer";
import { getPromptLanguageName } from "../_utils/prompt-language";
import { selectPromptVariants } from "../_utils/prompt-variants";
import regionalForms from "../_utils/regional-forms.prompt.md";
import template from "./read-student-writing.prompt.md";

/**
 * Starts from what reads exam essays (`grade-essay`), where these three answered best and all have a
 * provider that keeps nothing. No comparison has run on students' own texts yet.
 */
const defaultModel = "meta/muse-ember";
const defaultReasoning: Reasoning = "high";

const fallbackModels = [
  { model: "google/gemini-3.8-flash", reasoning: "low" },
  "anthropic/claude-haiku-5.5",
] as const;

const OLDEST_CHILD = 10;
const TOP_LEVEL = 4;

const schema = z.object({
  canRead: z.boolean(),
  note: z.string(),
  points: z.array(
    z.object({
      id: z.string(),
      level: z.int().min(1).max(TOP_LEVEL),
      quote: z.string().nullable(),
      reason: z.string(),
    }),
  ),
});

export type StudentWritingSchema = z.infer<typeof schema>;

export type StudentWritingParams = {
  /** How old students of their grade are. */
  age: number;
  analytics?: AiGenerationContext;
  /** Their last version and what the teacher wrote about it. */
  before?: { teacherSaid: string; text: string } | null;
  /** The school's, which the note and the reasons are written in. */
  language: string;
  model?: string;
  reasoning?: Reasoning;
  rubric: readonly { criterion: string; description: string; id: string }[];
  /** What was asked. */
  task: string;
  text: string;
  useFallback?: boolean;
};

/** A first read of a student's text for their teacher. No name goes in: the caller never passes one. */
export async function readStudentWriting({
  age,
  analytics,
  before = null,
  language,
  model = defaultModel,
  reasoning = defaultReasoning,
  rubric,
  task,
  text,
  useFallback = true,
}: StudentWritingParams) {
  const variants = { again: before !== null, children: age <= OLDEST_CHILD };

  const systemPrompt = `${selectPromptVariants({ template, variants })}\n${regionalForms}`
    .replaceAll("{{AGE}}", String(age))
    .replaceAll("{{LANGUAGE}}", getPromptLanguageName({ language }));

  const userPrompt = formatUntrustedInput({
    RUBRIC: JSON.stringify(rubric),
    TASK: task,
    ...(before && { BEFORE: before.text, TEACHER_SAID: before.teacherSaid }),
    STUDENT_TEXT: text,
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
            reasoning,
            serviceTier: taskServiceTier("read-student-writing"),
            useFallback,
          }),
          reasoning,
        }),
      ),
    systemPrompt,
    task: "read-student-writing",
  });

  return { data: result.output, provenance, systemPrompt, usage: result.usage, userPrompt };
}
