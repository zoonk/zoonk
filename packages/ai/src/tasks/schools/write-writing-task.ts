import "server-only";
import { formatLocalContext } from "../_utils/language-context";
import { type ClassFix, formatFix } from "./format-school-class";
import {
  type WritingTaskContext,
  formatReadFor,
  formatShelf,
  formatWritingItem,
} from "./format-writing-task";
import { type SchoolTaskOptions, runSchoolTask } from "./run-school-task";
import promptTemplate from "./write-writing-task.prompt.md";
import { type WrittenTask, writtenTaskSchema } from "./writing-task-schema";

/** The class's own writer and what backs it up: no model was compared on this yet. */
const CHAIN = ["anthropic/claude-opus-5.6", "google/gemini-4-neon"] as const;

export type WriteWritingTaskParams = SchoolTaskOptions &
  WritingTaskContext & { fix?: ClassFix<WrittenTask> };

/** Also fixes one: `fix` holds it as it is and what's wrong with it. */
export function writeWritingTask(params: WriteWritingTaskParams) {
  const { country, fix, language, readFor, shelf, stage } = params;

  const lines = [
    ...formatWritingItem(params),
    formatLocalContext({ country, language, register: false, stage }),
    formatReadFor(readFor),
    ...formatShelf(shelf),
    ...formatFix(fix),
  ];

  return runSchoolTask<WrittenTask>({
    analytics: params.analytics,
    chain: CHAIN,
    language,
    model: params.model,
    reasoning: params.reasoning,
    schema: writtenTaskSchema,
    stage,
    task: "write-writing-task",
    template: promptTemplate,
    useFallback: params.useFallback,
    userPrompt: lines.join("\n\n"),
    variants: { fix: Boolean(fix), shelf: shelf.length > 0 },
  });
}
