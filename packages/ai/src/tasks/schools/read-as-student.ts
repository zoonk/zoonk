import "server-only";
import { z } from "zod";
import { formatEarlier } from "./format-school-class";
import promptTemplate from "./read-as-student.prompt.md";
import { type SchoolTaskOptions, runSchoolTask } from "./run-school-task";

/**
 * On 4 texts, two of them with planted adult words or a cruel answer (23 Dec 2026, 1 run each),
 * Flash, Luna and Haiku 5.5 all stopped where they should and nowhere else, at $3.28, $0.49 and
 * $0.90 per 1k: too easy to choose by. Flash stays for whole lessons, the only one tried on them.
 */
const CHAIN = ["google/gemini-3.8-flash", "openai/gpt-6.1-sol"] as const;

/* oxlint-disable eslint/sort-keys -- Structured output follows schema property order: where and what before how to fix it. */
const schema = z.object({
  problems: z.array(
    z.object({
      where: z.number().int(),
      quote: z.string(),
      problem: z.string(),
      fix: z.string(),
      stops: z.boolean(),
    }),
  ),
});
/* oxlint-enable eslint/sort-keys */

export type StudentReading = z.infer<typeof schema>;

export type ReadAsStudentParams = SchoolTaskOptions & {
  /** What the last reading found, when this text was fixed for it. */
  earlier?: readonly string[];
  /** What a student sees or hears, in order. */
  pieces: readonly string[];
};

/** Reads something written for a student as a student of that age, `where` numbered from 1. */
export function readAsStudent({ earlier, pieces, ...options }: ReadAsStudentParams) {
  return runSchoolTask<StudentReading>({
    ...options,
    chain: CHAIN,
    schema,
    task: "read-as-student",
    template: promptTemplate,
    userPrompt: [
      `PIECES:\n\n${pieces.map((piece, index) => `${index + 1}. ${piece}`).join("\n\n")}`,
      ...formatEarlier(earlier),
    ].join("\n\n"),
    variants: { again: Boolean(earlier) },
  });
}
