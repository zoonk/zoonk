import "server-only";
import { formatLocalContext } from "../_utils/language-context";
import { type HeardLessonContext, formatHeardContext } from "./format-heard-lesson";
import { type ClassFix, formatFix } from "./format-school-class";
import { type HeardLesson, heardLessonSchema } from "./heard-lesson-schema";
import { type SchoolTaskOptions, runSchoolTask } from "./run-school-task";
import promptTemplate from "./write-heard-lesson.prompt.md";

/** The class's own writer and what backs it up: no model was compared on this yet. */
const CHAIN = ["anthropic/claude-opus-5.6", "google/gemini-4-neon"] as const;

export type WriteHeardLessonParams = Omit<SchoolTaskOptions, "stage"> &
  HeardLessonContext & { fix?: ClassFix<HeardLesson> };

/**
 * A whole lesson for children who don't read yet, planned and written in one call. Also fixes one: `fix` holds
 * it as it is and what's wrong with it.
 */
export function writeHeardLesson(params: WriteHeardLessonParams) {
  const { country, curriculum, fix, language, material } = params;
  const stage = "firstReaders" as const;

  return runSchoolTask<HeardLesson>({
    analytics: params.analytics,
    chain: CHAIN,
    isShared: !material,
    language,
    model: params.model,
    reasoning: params.reasoning,
    schema: heardLessonSchema,
    stage,
    task: "write-heard-lesson",
    template: promptTemplate,
    useFallback: params.useFallback,
    userPrompt: [
      ...formatHeardContext(params),
      formatLocalContext({ country, language, stage }),
      ...formatFix(fix),
    ].join("\n\n"),
    variants: { curriculum: Boolean(curriculum), fix: Boolean(fix), material: Boolean(material) },
  });
}
