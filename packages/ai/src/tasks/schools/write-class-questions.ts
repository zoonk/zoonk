import "server-only";
import { formatLocalContext } from "../_utils/language-context";
import { type CurriculumItem, formatOfficialItems } from "../_utils/lesson-curriculum";
import {
  type ClassContext,
  type ClassFix,
  formatFix,
  formatParts,
  formatSources,
} from "./format-school-class";
import { type SchoolTaskOptions, runSchoolTask } from "./run-school-task";
import { type ClassQuestions, type SchoolClass, classQuestionsSchema } from "./school-class-schema";
import promptTemplate from "./write-class-questions.prompt.md";

/**
 * On the same class's questions (23 Dec 2026, 1 run each), every key was right in all three. Opus's
 * exercises each asked for another move (build from measures, find someone's mistake, write the
 * steps for a classmate) at $220/1k; Sol's ($32/1k) leaned on naming and defining; Neon cost $427/1k
 * and took 202 s.
 */
const CHAIN = ["anthropic/claude-opus-5.6", "google/gemini-4-neon"] as const;

export type WriteClassQuestionsParams = SchoolTaskOptions &
  ClassContext & { fix?: ClassFix<ClassQuestions>; item: CurriculumItem; plan: SchoolClass };

/** Also fixes them: `fix` holds the questions as they are and what's wrong with them. */
export function writeClassQuestions(params: WriteClassQuestionsParams) {
  const { country, fix, grade, item, language, parts, plan, sources, stage, subject } = params;

  const lines = [
    `SUBJECT: ${subject}`,
    `GRADE: ${grade}`,
    formatLocalContext({ country, language, register: false, stage }),
    formatOfficialItems([item]),
    formatParts("PARTS", parts),
    `CLASS:\n${JSON.stringify(plan, null, 1)}`,
    ...formatSources(sources),
    ...formatFix(fix),
  ];

  return runSchoolTask<ClassQuestions>({
    analytics: params.analytics,
    chain: CHAIN,
    language,
    model: params.model,
    reasoning: params.reasoning,
    schema: classQuestionsSchema,
    stage,
    task: "write-class-questions",
    template: promptTemplate,
    useFallback: params.useFallback,
    userPrompt: lines.join("\n\n"),
    variants: { fix: Boolean(fix), sources: Boolean(sources) },
  });
}
