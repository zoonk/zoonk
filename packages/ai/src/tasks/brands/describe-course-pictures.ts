import "server-only";
import { toPlainLine } from "@zoonk/utils/text-repairs";
import { z } from "zod";
import { formatUntrustedInput } from "../../evaluate/untrusted-input";
import { type AiGenerationContext } from "../../provenance/ai-generation-event";
import { type Reasoning, taskServiceTier } from "../../provider-options";
import { runObjectTask } from "../_utils/run-object-task";
import systemPrompt from "./describe-course-pictures.prompt.md";

/**
 * Read side by side on 108 courses of 10 real companies in 6 languages (28 Dec 2026): Terra named one
 * thing that shows the problem ("a jammed stapler"), where Haiku often added props with writing on
 * them or a symbol ("a pencil with a question mark eraser").
 */
const defaultModel = "openai/gpt-6.1-terra";
const defaultReasoning: Reasoning = "none";
const fallbackModels = [{ model: "anthropic/claude-haiku-5.5", reasoning: "low" }] as const;

const schema = z.object({ pictures: z.array(z.object({ course: z.int(), picture: z.string() })) });

export type DescribeCoursePicturesParams = {
  company: string;
  courses: readonly { line: string; product: string; title: string }[];
  model?: string;
  reasoning?: Reasoning;
  useFallback?: boolean;
  analytics?: AiGenerationContext;
};

/**
 * The object to photograph for each course's card, in the order the courses came: null for one the
 * model left out.
 */
export async function describeCoursePictures({
  analytics,
  company,
  courses,
  model = defaultModel,
  reasoning = defaultReasoning,
  useFallback = true,
}: DescribeCoursePicturesParams) {
  const userPrompt = formatUntrustedInput({
    COMPANY: company,
    COURSES: courses
      .map(({ line, product, title }, index) => `${index + 1}. ${title} (${product})\n   ${line}`)
      .join("\n"),
  });

  const { provenance, result } = await runObjectTask({
    analytics,
    fallbackModels,
    libraryInput: true,
    model,
    reasoning,
    schema,
    serviceTier: taskServiceTier("describe-course-pictures"),
    systemPrompt,
    task: "describe-course-pictures",
    useFallback,
    userPrompt,
  });

  const byNumber = new Map(
    result.output.pictures.map(({ course, picture }) => [course, toPlainLine(picture)]),
  );

  return {
    data: { pictures: courses.map((_course, index) => byNumber.get(index + 1) || null) },
    provenance,
    systemPrompt,
    usage: result.usage,
    userPrompt,
  };
}
