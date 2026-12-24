import "server-only";
import { z } from "zod";
import {
  type CurriculumPart,
  type OfficialItem,
  formatOfficialItems,
} from "../_utils/lesson-curriculum";
import {
  type ClassContext,
  formatEarlier,
  formatParts,
  formatSources,
} from "./format-school-class";
import promptTemplate from "./review-school-class.prompt.md";
import { type SchoolTaskOptions, runSchoolTask } from "./run-school-task";
import { type AtHome, type ClassQuestions, type SchoolClass } from "./school-class-schema";

/**
 * The writer is Claude, so its reader is from another family. On 4 classes, 1 run each (23 Dec
 * 2026), Sol and Astra found the same missing half of the item, shortage of material and wrong
 * answer letters, and each named one more real flaw of the activity, at $27/1k against $133/1k.
 */
const CHAIN = ["openai/gpt-6.1-sol", "openai/gpt-6-astra", "google/gemini-4-neon"] as const;

/* oxlint-disable eslint/sort-keys -- Structured output follows schema property order: the work is done before anything is judged. */
const schema = z.object({
  solved: z.array(z.object({ question: z.string(), answer: z.string(), agrees: z.boolean() })),
  parts: z.array(z.object({ part: z.number().int(), evidence: z.string(), isTaught: z.boolean() })),
  problems: z.array(
    z.object({
      piece: z.enum(["plan", "activity", "check", "worksheet", "home"]),
      where: z.string(),
      quote: z.string(),
      problem: z.string(),
      fix: z.string(),
      replacement: z.string().nullable(),
      stops: z.boolean(),
    }),
  ),
});
/* oxlint-enable eslint/sort-keys */

export type SchoolClassReview = z.infer<typeof schema>;

export type ReviewSchoolClassParams = SchoolTaskOptions &
  Omit<ClassContext, "country"> & {
    atHome?: AtHome | null;
    /** What the last reading found, when this draft was fixed for it. */
    earlier?: readonly string[];
    /** The titles of the lessons a room with tablets can use. */
    lessons: readonly { title: string }[];
    inClass: readonly CurriculumPart[];
    item: OfficialItem;
    minutes: number;
    plan: SchoolClass;
    questions: ClassQuestions;
  };

/** Reads a class as a teacher of that subject and grade who'd give it tomorrow. */
export function reviewSchoolClass(params: ReviewSchoolClassParams) {
  const { atHome, earlier, grade, inClass, item, lessons } = params;
  const { parts, plan, questions, sources, subject } = params;

  const lines = [
    `SUBJECT: ${subject}`,
    `GRADE: ${grade}`,
    formatOfficialItems([item]),
    formatParts("PARTS", parts),
    formatParts("IN_CLASS", inClass),
    ...formatSources(sources),
    `LESSONS: ${lessons.map(({ title }) => `"${title}"`).join(", ") || "none"}`,
    `CLASS:\n${JSON.stringify(plan, null, 1)}`,
    `QUESTIONS:\n${JSON.stringify(questions, null, 1)}`,
    ...(atHome ? [`AT_HOME:\n${JSON.stringify(atHome, null, 1)}`] : []),
    ...formatEarlier(earlier),
  ];

  return runSchoolTask<SchoolClassReview>({
    analytics: params.analytics,
    chain: CHAIN,
    language: params.language,
    minutes: params.minutes,
    model: params.model,
    reasoning: params.reasoning,
    schema,
    stage: params.stage,
    task: "review-school-class",
    template: promptTemplate,
    useFallback: params.useFallback,
    userPrompt: lines.join("\n\n"),
    variants: { again: Boolean(earlier), home: Boolean(atHome), sources: Boolean(sources) },
  });
}
