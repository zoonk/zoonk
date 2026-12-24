import "server-only";
import { z } from "zod";
import { formatLocalContext } from "../_utils/language-context";
import { type ContentStage } from "../_utils/stage";
import { type SchoolTaskOptions, runSchoolTask } from "./run-school-task";
import promptTemplate from "./write-test-question.prompt.md";

/**
 * Starts from what writes the library's own questions (`generate-items`), with the class writer's
 * backup. No comparison has run on its own cases yet.
 */
const CHAIN = ["openai/gpt-6.1-terra", "anthropic/claude-opus-5.6"] as const;

/* oxlint-disable eslint/sort-keys -- Structured output follows schema property order: the question before its answers. */
const testQuestionSchema = z.object({
  question: z.string(),
  options: z.array(
    z.object({ text: z.string(), isRight: z.boolean(), mistake: z.string().nullable() }),
  ),
});
/* oxlint-enable eslint/sort-keys */

export type WrittenTestQuestion = z.infer<typeof testQuestionSchema>;

export type WriteTestQuestionParams = Omit<SchoolTaskOptions, "stage"> & {
  /** The test's questions on this skill, so this one isn't another of them. */
  asked: readonly string[];
  country: string;
  grade: string;
  skill: { description: string; name: string };
  /** Null for students of 15 and older. */
  stage: ContentStage | null;
};

export function writeTestQuestion(params: WriteTestQuestionParams) {
  const { asked, country, grade, language, skill, stage } = params;

  const lines = [
    `SKILL: ${skill.name}\nSKILL_DESCRIPTION: ${skill.description}`,
    `GRADE: ${grade}`,
    formatLocalContext({ country, language, register: false, stage }),
    `ALREADY_ASKED:\n${asked.length > 0 ? asked.map((text) => `- ${text}`).join("\n") : "nothing yet"}`,
  ];

  return runSchoolTask<WrittenTestQuestion>({
    analytics: params.analytics,
    chain: CHAIN,
    language,
    model: params.model,
    reasoning: params.reasoning,
    schema: testQuestionSchema,
    stage,
    task: "write-test-question",
    template: promptTemplate,
    useFallback: params.useFallback,
    userPrompt: lines.join("\n\n"),
  });
}
