import "server-only";
import { z } from "zod";
import { formatEarlier } from "./format-school-class";
import {
  type WritingTaskContext,
  formatReadFor,
  formatWritingItem,
  formatWrittenTask,
} from "./format-writing-task";
import promptTemplate from "./review-writing-task.prompt.md";
import { type SchoolTaskOptions, runSchoolTask } from "./run-school-task";
import { type WrittenTask } from "./writing-task-schema";

/** The class's own reader, from another family than the writer: no model was compared on this yet. */
const CHAIN = ["openai/gpt-6.1-sol", "openai/gpt-6-astra", "google/gemini-4-neon"] as const;

/* oxlint-disable eslint/sort-keys -- Structured output follows schema property order: the work is done before anything is judged. */
const schema = z.object({
  tried: z.string(),
  evidence: z.string(),
  isAsked: z.boolean(),
  problems: z.array(
    z.object({
      piece: z.enum(["request", "texts"]),
      quote: z.string(),
      problem: z.string(),
      fix: z.string(),
      replacement: z.string().nullable(),
      stops: z.boolean(),
    }),
  ),
});
/* oxlint-enable eslint/sort-keys */

export type WritingTaskReview = z.infer<typeof schema>;

export type ReviewWritingTaskParams = SchoolTaskOptions &
  WritingTaskContext & {
    /** What the last reading found, when this one was fixed for it. */
    earlier?: readonly string[];
    written: WrittenTask;
  };

/** Reads something to write as a teacher of that subject and grade who'd give it tomorrow. */
export function reviewWritingTask(params: ReviewWritingTaskParams) {
  const { earlier, readFor, shelf, written } = params;

  const lines = [
    ...formatWritingItem(params),
    formatReadFor(readFor.filter(({ kind }) => kind === written.kind)),
    formatWrittenTask({ shelf, task: written }),
    ...formatEarlier(earlier),
  ];

  return runSchoolTask<WritingTaskReview>({
    analytics: params.analytics,
    chain: CHAIN,
    language: params.language,
    model: params.model,
    reasoning: params.reasoning,
    schema,
    stage: params.stage,
    task: "review-writing-task",
    template: promptTemplate,
    useFallback: params.useFallback,
    userPrompt: lines.join("\n\n"),
    variants: { again: Boolean(earlier), kind: written.kind !== null },
  });
}
