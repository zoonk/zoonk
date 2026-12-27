import "server-only";
import { z } from "zod";
import { type AiGenerationContext } from "../../provenance/ai-generation-event";
import { type Reasoning, type ServiceTier } from "../../provider-options";
import { formatChapterLessons } from "../_utils/chapter-lessons";
import { formatLessonDocuments } from "../_utils/lesson-documents";
import { formatLessonExams } from "../_utils/lesson-exams";
import { fillPromptLanguages, getPromptLanguageName } from "../_utils/prompt-language";
import { selectPromptVariants } from "../_utils/prompt-variants";
import { formatReadersKnow } from "../_utils/readers-know";
import { runObjectTask } from "../_utils/run-object-task";
import { getVerbForm } from "../_utils/verb-form";
import { type LessonSpecParams } from "../lesson-spec/lesson-spec";
import promptTemplate from "./lesson-brief.prompt.md";

/**
 * The lesson planner's own model and fallbacks (`lesson-spec.ts`): it names, splits and describes a
 * lesson from the same facts, without its screens.
 */
const defaultModel = "openai/gpt-6.1-sol";
const defaultFallbackModels = ["openai/gpt-6.1-terra", "anthropic/claude-opus-5.6"] as const;

const skillSchema = z.object({
  description: z.string(),
  example: z.string(),
  hard: z.boolean(),
  name: z.string(),
  topic: z.string(),
  useCase: z.string(),
});

const briefedLessonSchema = z.object({
  canDo: z.string(),
  description: z.string(),
  facts: z.array(z.string()).min(1),
  goal: z.string(),
  learner: z.string(),
  skills: z.array(skillSchema).min(1),
  title: z.string(),
});

const schema = z.object({
  lessons: z.array(briefedLessonSchema).min(1),
  made: z.enum(["drawing", "tool"]),
});

export type BriefedLesson = z.infer<typeof briefedLessonSchema>;

export type LessonBriefParams = Pick<
  LessonSpecParams,
  | "chapterLessons"
  | "chapterTitle"
  | "country"
  | "courseTitle"
  | "exams"
  | "language"
  | "lessonCanDo"
  | "lessonDescription"
  | "lessonTitle"
  | "level"
  | "practitioner"
  | "readersKnow"
  | "skills"
  | "sources"
> & {
  analytics?: AiGenerationContext;
  fallbackModels?: readonly string[];
  libraryInput: boolean;
  model?: string;
  reasoning?: Reasoning;
  serviceTier?: ServiceTier;
  useFallback?: boolean;
};

function formatInput(params: Omit<LessonBriefParams, "libraryInput">): string {
  const { country, language, skills = [] } = params;

  return `LANGUAGE: ${getPromptLanguageName({ language, region: country })}
VERB_FORM: ${getVerbForm(language)}
LEVEL: ${params.level}
${formatReadersKnow(params.readersKnow)}COURSE_TITLE: ${params.courseTitle}
CHAPTER_TITLE: ${params.chapterTitle}
LESSON_TITLE: ${params.lessonTitle}
LESSON_DESCRIPTION: ${params.lessonDescription}
LESSON_CAN_DO: ${params.lessonCanDo ?? "none"}
OUTLINE_SKILLS: ${skills.join("; ") || "none"}
${formatLessonExams(params.exams)}
CHAPTER_LESSONS: ${formatChapterLessons(params.chapterLessons)}
${formatLessonDocuments({ sources: params.sources })}`;
}

/** Decides a lesson's one idea and what's true about it, and whether a drawing can teach it. */
export async function briefLesson({
  analytics,
  fallbackModels = defaultFallbackModels,
  libraryInput,
  model = defaultModel,
  reasoning = "low",
  serviceTier,
  useFallback = true,
  ...params
}: LessonBriefParams) {
  const systemPrompt = fillPromptLanguages({
    learnerLanguage: params.language,
    learnerRegion: params.country,
    template: selectPromptVariants({
      template: promptTemplate,
      variants: {
        exams: (params.exams?.length ?? 0) > 0,
        practitioner: Boolean(params.practitioner),
        readersKnow: Boolean(params.readersKnow),
        sources: Boolean(params.sources),
      },
    }),
  });

  const userPrompt = formatInput(params);

  const { provenance, result } = await runObjectTask({
    analytics,
    fallbackModels,
    libraryInput,
    model,
    reasoning,
    schema,
    serviceTier,
    systemPrompt,
    task: "lesson-brief",
    useFallback,
    userPrompt,
  });

  return { data: result.output, provenance, systemPrompt, usage: result.usage, userPrompt };
}
