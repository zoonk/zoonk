import "server-only";
import { z } from "zod";
import {
  type HeardLessonContext,
  formatHeardContext,
  formatHeardLesson,
} from "./format-heard-lesson";
import { formatEarlier } from "./format-school-class";
import { type HeardLesson } from "./heard-lesson-schema";
import promptTemplate from "./review-heard-lesson.prompt.md";
import { type SchoolTaskOptions, runSchoolTask } from "./run-school-task";

/** The class's own reader, from another family than the writer: no model was compared on this yet. */
const CHAIN = ["openai/gpt-6.1-sol", "openai/gpt-6-astra", "google/gemini-4-neon"] as const;

/* oxlint-disable eslint/sort-keys -- Structured output follows schema property order: the lesson is done before anything is judged. */
const schema = z.object({
  tried: z.array(z.object({ screen: z.number().int(), picked: z.string(), because: z.string() })),
  verdicts: z.array(z.object({ part: z.number().int(), isTaught: z.boolean() })),
  problems: z.array(
    z.object({
      screen: z.number().int(),
      quote: z.string(),
      problem: z.string(),
      fix: z.string(),
      stops: z.boolean(),
    }),
  ),
});
/* oxlint-enable eslint/sort-keys */

export type HeardLessonReview = z.infer<typeof schema>;

export type ReviewHeardLessonParams = Omit<SchoolTaskOptions, "stage"> &
  HeardLessonContext & {
    /** What the last reading found, when this one was fixed for it. */
    earlier?: readonly string[];
    lesson: HeardLesson;
  };

/** Does the lesson as a child of 6 who can't read, then judges it as their teacher. */
export function reviewHeardLesson(params: ReviewHeardLessonParams) {
  const { curriculum, earlier, lesson, material } = params;

  return runSchoolTask<HeardLessonReview>({
    analytics: params.analytics,
    chain: CHAIN,
    isShared: !material,
    language: params.language,
    model: params.model,
    reasoning: params.reasoning,
    schema,
    stage: "firstReaders",
    task: "review-heard-lesson",
    template: promptTemplate,
    useFallback: params.useFallback,
    userPrompt: [
      ...formatHeardContext(params),
      formatHeardLesson(lesson),
      ...formatEarlier(earlier),
    ].join("\n\n"),
    variants: {
      again: Boolean(earlier),
      curriculum: Boolean(curriculum),
      material: Boolean(material),
    },
  });
}
