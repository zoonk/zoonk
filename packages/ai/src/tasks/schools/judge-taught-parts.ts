import "server-only";
import { z } from "zod";
import { type LessonCurriculum, formatLessonCurriculum } from "../_utils/lesson-curriculum";
import promptTemplate from "./judge-taught-parts.prompt.md";
import { type SchoolTaskOptions, runSchoolTask } from "./run-school-task";

/** From another family than the lesson's writer, so it doesn't pass over its own habits. */
const CHAIN = ["openai/gpt-6.1-sol", "google/gemini-3.8-flash"] as const;

/* oxlint-disable eslint/sort-keys -- Structured output follows schema property order: what the lesson does comes before whether it's enough. */
const schema = z.object({
  parts: z.array(
    z.object({
      part: z.number().int(),
      here: z.string(),
      shown: z.string(),
      done: z.string(),
      isTaught: z.boolean(),
      fix: z.string().nullable(),
    }),
  ),
});
/* oxlint-enable eslint/sort-keys */

export type TaughtPartsJudgement = z.infer<typeof schema>;

export type JudgeTaughtPartsParams = SchoolTaskOptions & {
  curriculum: LessonCurriculum;
  /** What's on the lesson's drawing and every place it has, as its writer read it. */
  drawing?: string;
  /** Every word of the lesson, in the order it's played. */
  lesson: unknown;
};

/** Whether a student who does the lesson learns each part of the curriculum it owes. */
export function judgeTaughtParts({
  curriculum,
  drawing,
  lesson,
  ...options
}: JudgeTaughtPartsParams) {
  return runSchoolTask<TaughtPartsJudgement>({
    ...options,
    chain: CHAIN,
    reasoning: options.reasoning ?? "low",
    schema,
    task: "judge-taught-parts",
    template: promptTemplate,
    userPrompt: [
      formatLessonCurriculum(curriculum).trim(),
      ...(drawing ? [`DRAWING:\n${drawing}`] : []),
      `LESSON:\n${JSON.stringify(lesson)}`,
    ].join("\n\n"),
    variants: { drawing: Boolean(drawing) },
  });
}
