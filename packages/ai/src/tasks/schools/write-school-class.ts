import "server-only";
import { formatLocalContext } from "../_utils/language-context";
import {
  type CurriculumPart,
  type OfficialItem,
  formatOfficialItems,
} from "../_utils/lesson-curriculum";
import {
  type ClassContext,
  type ClassFix,
  type ClassLesson,
  formatClassLessons,
  formatFix,
  formatParts,
  formatSources,
} from "./format-school-class";
import { type SchoolTaskOptions, runSchoolTask } from "./run-school-task";
import { type WrittenClass, writtenClassSchema } from "./school-class-schema";
import promptTemplate from "./write-school-class.prompt.md";

/**
 * On the class about parallel lines (23 Dec 2026, 1 run each), Opus's started on a question half a
 * room gets wrong, had every pair slide the set square, and its measures came out right, at $239/1k
 * (95 s). Sol's ($39/1k) opened on one nobody misses and never drew a parallel by sliding. Neon's
 * was right but longer and dearer ($315/1k, 152 s), so it only backs Opus up.
 */
const CHAIN = ["anthropic/claude-opus-5.6", "google/gemini-4-neon"] as const;

export type WriteSchoolClassParams = SchoolTaskOptions &
  ClassContext & {
    fix?: ClassFix<WrittenClass>;
    /** The parts students do in the room. */
    inClass: readonly CurriculumPart[];
    item: OfficialItem;
    lessons: readonly ClassLesson[];
    minutes: number;
  };

/** Also fixes one: `fix` holds the class as it is and what's wrong with it. */
export function writeSchoolClass(params: WriteSchoolClassParams) {
  const { country, fix, grade, inClass, item, lessons, minutes, sources, subject } = params;
  const { language, stage } = params;

  const lines = [
    `SUBJECT: ${subject}`,
    `GRADE: ${grade}`,
    formatLocalContext({ country, language, register: false, stage }),
    formatOfficialItems([item]),
    formatParts("IN_CLASS", inClass),
    formatClassLessons(lessons),
    ...formatSources(sources),
    ...formatFix(fix),
  ];

  return runSchoolTask<WrittenClass>({
    analytics: params.analytics,
    chain: CHAIN,
    language,
    minutes,
    model: params.model,
    reasoning: params.reasoning,
    schema: writtenClassSchema,
    stage,
    task: "write-school-class",
    template: promptTemplate,
    useFallback: params.useFallback,
    userPrompt: lines.join("\n\n"),
    variants: { fix: Boolean(fix), sources: Boolean(sources) },
  });
}
