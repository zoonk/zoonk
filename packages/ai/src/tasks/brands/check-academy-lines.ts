import "server-only";
import { toPlainLine } from "@zoonk/utils/text-repairs";
import { z } from "zod";
import { formatUntrustedInput } from "../../evaluate/untrusted-input";
import { type AiGenerationContext } from "../../provenance/ai-generation-event";
import { type Reasoning, taskServiceTier } from "../../provider-options";
import { runObjectTask } from "../_utils/run-object-task";
import systemPrompt from "./check-academy-lines.prompt.md";

/** From another family than the writer's, so it doesn't share the writer's blind spots. */
const defaultModel = "openai/gpt-6.1-terra";
const defaultReasoning: Reasoning = "medium";
const fallbackModels = ["anthropic/claude-sonnet-5.6"] as const;

/* oxlint-disable sort-keys -- The reason comes before the verdict it supports. */
const schema = z.object({
  courses: z.array(
    z.object({
      number: z.number().int(),
      why: z.string(),
      verdict: z.enum(["keep", "fix", "drop"]),
      line: z.string(),
    }),
  ),
});
/* oxlint-enable sort-keys */

export type AcademyLineVerdict = z.infer<typeof schema>["courses"][number];

export type CheckAcademyLinesParams = {
  company: string;
  courses: readonly { lessons: readonly string[]; line: string; title: string }[];
  model?: string;
  reasoning?: Reasoning;
  useFallback?: boolean;
  analytics?: AiGenerationContext;
};

export async function checkAcademyLines({
  analytics,
  company,
  courses,
  model = defaultModel,
  reasoning = defaultReasoning,
  useFallback = true,
}: CheckAcademyLinesParams) {
  const userPrompt = formatUntrustedInput({
    COMPANY: company,
    COURSES: courses
      .map(({ lessons, line, title }, index) =>
        [`${index + 1}. ${title}`, `Line: ${line}`, `Lessons: ${lessons.join(" | ")}`].join("\n"),
      )
      .join("\n\n"),
  });

  const { provenance, result } = await runObjectTask({
    analytics,
    fallbackModels,
    libraryInput: true,
    model,
    reasoning,
    schema,
    serviceTier: taskServiceTier("check-academy-lines"),
    systemPrompt,
    task: "check-academy-lines",
    useFallback,
    userPrompt,
  });

  return {
    data: {
      courses: result.output.courses.map((course) => ({
        ...course,
        line: toPlainLine(course.line),
      })),
    },
    provenance,
    systemPrompt,
    usage: result.usage,
    userPrompt,
  };
}
