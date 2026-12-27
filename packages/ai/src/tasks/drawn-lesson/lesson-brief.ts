import "server-only";
import { z } from "zod";
import { type AiGenerationContext } from "../../provenance/ai-generation-event";
import { type Reasoning, type ServiceTier } from "../../provider-options";
import { formatChapterLessons } from "../_utils/chapter-lessons";
import { formatLessonDocuments } from "../_utils/lesson-documents";
import { formatLessonExams } from "../_utils/lesson-exams";
import { formatLessonLens } from "../_utils/lesson-lens";
import { fillPromptLanguages, getPromptLanguageName } from "../_utils/prompt-language";
import { selectPromptVariants } from "../_utils/prompt-variants";
import { formatReadersKnow } from "../_utils/readers-know";
import { runObjectTask } from "../_utils/run-object-task";
import { getVerbForm } from "../_utils/verb-form";
import {
  LESSON_KIND_RULES,
  type LessonKindParams,
  formatLessonKind,
  getKindTitleProblem,
  getLessonKindVariants,
  keepKindSize,
} from "../lesson-spec/lesson-kinds";
import { type LessonSpecParams } from "../lesson-spec/lesson-spec";
import promptTemplate from "./lesson-brief.prompt.md";

/**
 * The lesson planner's own model and fallbacks (`lesson-spec.ts`): it names, splits and describes a
 * lesson from the same facts, without its screens.
 */
const defaultModel = "openai/gpt-6.1-sol";
const defaultFallbackModels = ["openai/gpt-6.1-terra", "anthropic/claude-opus-5.6"] as const;

/** Somebody short of time gets fewer screens, whatever an ordinary lesson has. */
const QUICK_NEEDS =
  "It's a quick lesson: two cases, or three only when its idea has three different results, and no surprise. One try, or two when the second needs something new. At most one screen between what it's for and the first case.";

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

const made = z.enum(["drawing", "tool"]);
const schema = z.object({ lessons: z.array(briefedLessonSchema).min(1), made });

const schemaWithNeeds = z.object({
  lessons: z.array(briefedLessonSchema.extend({ needs: z.array(z.string()).min(1) })).min(1),
  made,
});

export type BriefedLesson = z.infer<typeof briefedLessonSchema> & { needs?: string[] };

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
  | "lens"
  | "lessonTitle"
  | "level"
  | "material"
  | "practitioner"
  | "readersKnow"
  | "skills"
  | "sources"
> &
  LessonKindParams & {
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
${formatLessonLens(params.lens)}${formatLessonDocuments({ material: params.material, sources: params.sources })}${formatLessonKind(params)}`;
}

/** An ordinary lesson and a quick one need nothing of whoever makes them that its facts don't say. */
function hasNeeds({ deepening, lens, material, secondTake }: LessonBriefParams): boolean {
  return [deepening, lens?.length, material, secondTake].some(Boolean);
}

/** Decides a lesson's one idea and what's true about it, and whether a drawing can teach it. */
export async function briefLesson(params: LessonBriefParams) {
  const {
    analytics,
    fallbackModels = defaultFallbackModels,
    libraryInput,
    model = defaultModel,
    reasoning = "low",
    serviceTier,
    useFallback = true,
  } = params;

  const needs = hasNeeds(params);

  const systemPrompt = fillPromptLanguages({
    learnerLanguage: params.language,
    learnerRegion: params.country,
    template: selectPromptVariants({
      template: promptTemplate.replace("{{KINDS}}", () => LESSON_KIND_RULES.trimEnd()),
      variants: {
        ...getLessonKindVariants(params),
        exams: (params.exams?.length ?? 0) > 0,
        lens: (params.lens?.length ?? 0) > 0,
        material: Boolean(params.material),
        needs,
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
    schema: needs ? schemaWithNeeds : schema,
    serviceTier,
    systemPrompt,
    task: "lesson-brief",
    useFallback,
    userPrompt,
  });

  const briefed: BriefedLesson[] = keepKindSize(params, result.output.lessons);
  const problem = getKindTitleProblem(params, briefed);

  if (problem) {
    throw new Error(problem);
  }

  const lessons = params.quick
    ? briefed.map((lesson) => ({ ...lesson, needs: [...(lesson.needs ?? []), QUICK_NEEDS] }))
    : briefed;

  return {
    data: { lessons, made: result.output.made },
    provenance,
    systemPrompt,
    usage: result.usage,
    userPrompt,
  };
}
