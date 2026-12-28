import "server-only";
import { z } from "zod";
import { type AiGenerationContext } from "../../provenance/ai-generation-event";
import { type Reasoning, type ServiceTier } from "../../provider-options";
import { formatCast } from "../_utils/cast";
import { type ChapterLesson, formatChapterLessons } from "../_utils/chapter-lessons";
import { draftAgainWhenFlawed } from "../_utils/draft-again";
import { formatLocalContext } from "../_utils/language-context";
import { type LessonCurriculum, formatLessonCurriculum } from "../_utils/lesson-curriculum";
import { formatDataTables } from "../_utils/lesson-data";
import { formatLessonDocuments } from "../_utils/lesson-documents";
import { type LessonExam, formatLessonExams } from "../_utils/lesson-exams";
import { type LessonLens, formatLessonLens } from "../_utils/lesson-lens";
import { getNoviceVariants } from "../_utils/novice-rules";
import { type PromptProduct, formatProduct } from "../_utils/product";
import { fillPromptLanguages, getPromptLanguageName } from "../_utils/prompt-language";
import { selectPromptVariants } from "../_utils/prompt-variants";
import { formatReadersKnow } from "../_utils/readers-know";
import { runObjectTask } from "../_utils/run-object-task";
import { type ContentStage, fillStageRules } from "../_utils/stage";
import { getVerbForm } from "../_utils/verb-form";
import { type CourseLevel } from "../curriculum/_utils/course-levels";
import { type ConfirmedDataTable } from "../data-tables/confirmed-data-table";
import activityRules from "./activities.prompt.md";
import { findDroppedSkills, findSharedLooks, findUntaughtParts } from "./lesson-coverage";
import {
  LESSON_KIND_RULES,
  type LessonKindParams,
  formatLessonKind,
  formatList,
  getKindTitleProblem,
  getLessonKindVariants,
  keepKindSize,
} from "./lesson-kinds";
import { LESSON_SCREEN_KINDS, type LessonSpec, getLessonSpecIssues } from "./lesson-spec-rules";
import specTemplate from "./lesson-spec.prompt.md";
import { LESSON_VISUAL_KINDS } from "./lesson-visuals";
import { normalizeLessonSpec } from "./normalize-lesson-spec";
import { practiceFitSchema } from "./practice-gap";

const systemPrompt = `${specTemplate.replace("{{ACTIVITIES}}", () => activityRules.trimEnd())}${LESSON_KIND_RULES}`;

/**
 * A shared plan is read by many learners, so it takes the planner that keeps the visual a screen needs: on
 * 22 visual plans (8 Nov 2026), a blind read preferred Sol on 11 and Terra on none. GPT-6.3 Astra writes
 * fewer wrong keys at twice the cost, but the lesson reviewer catches those (`astra-6-3-visual`, 11 Dec
 * 2026). A learner's own lesson is planned with its scope's models.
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

const screenSchema = z.object({
  activityTemplate: z.string().nullable(),
  brief: z.string(),
  kind: z.enum(LESSON_SCREEN_KINDS.filter((kind) => kind !== "activity")),
  skills: z.array(z.number().int()),
  visual: z.string().nullable(),
  visualKind: z.enum(LESSON_VISUAL_KINDS),
});

/* oxlint-disable eslint/sort-keys -- Structured output follows schema property order: whether the skill is writing is settled from the goal before a case or a tool is chosen. */
const lessonSchema = z.object({
  canDo: z.string(),
  drawingSkill: z.boolean(),
  speakingSkill: z.boolean(),
  writingSkill: z.boolean(),
  description: z.string(),
  practiceFit: practiceFitSchema,
  screens: z.array(screenSchema),
  skills: z.array(skillSchema),
  title: z.string(),
});
/* oxlint-enable eslint/sort-keys */

const schema = z.object({ lessons: z.array(lessonSchema) });

const screenNumbers = z.array(z.number().int());

const partCoverageSchema = z.object({
  part: z.number().int(),
  practicedOn: screenNumbers,
  taughtOn: screenNumbers,
});

/** Both point at the planned screens, so they come once there are screens to point at. */
const curriculumLessonSchema = lessonSchema.extend({
  coverage: z.array(partCoverageSchema),
  things: z.array(z.object({ look: z.string(), name: z.string() })),
});

const curriculumSchema = z.object({ lessons: z.array(curriculumLessonSchema).length(1) });

type ActivityTemplateOption = { id: string; description: string; explore: boolean };

export type LessonSpecParams = LessonKindParams & {
  practitioner?: boolean;
  /** The age the lesson is for; without one, teens and adults. */
  stage?: ContentStage | null;
  /** What a school's official curriculum expects of the lesson, which is then never split. */
  curriculum?: LessonCurriculum;
  /** What the people who take the lesson already have and can do, when it isn't nothing. */
  readersKnow?: string;
  language: string;
  /** The country the course is set in; null is the language's own. */
  country: string | null;
  /** A language lesson's: it happens where this language is spoken, whatever `country` says. */
  targetLanguage?: string | null;
  level: CourseLevel;
  courseTitle: string;
  chapterTitle: string;
  lessonTitle: string;
  lessonDescription: string;
  lessonCanDo?: string;
  skills?: string[];
  chapterLessons?: ChapterLesson[];
  activityTemplates: ActivityTemplateOption[];
  material?: string;
  /** The company whose own people the lesson is for; `material` is then what it wrote for them. */
  team?: string;
  sources?: string;
  data?: readonly ConfirmedDataTable[];
  exams?: LessonExam[];
  /** The branded product a product course's lesson teaches people to use. */
  product?: PromptProduct | null;
  /** Built for one learner's own goal and never shared, so its pictures aren't reused. */
  isPrivate?: boolean;
  lens?: LessonLens;
  /** Otherwise the lesson plans only checks learners answer by picking. */
  shortAnswers?: boolean;
  model?: string;
  fallbackModels?: readonly string[];
  serviceTier?: ServiceTier;
  useFallback?: boolean;
  reasoning?: Reasoning;
  analytics?: AiGenerationContext;
};

/** Several when the planner split a lesson that didn't fit. */
type LessonSpecResult = { lessons: LessonSpec[] };

function buildSystemPrompt(params: LessonSpecParams): string {
  return fillPromptLanguages({
    learnerLanguage: params.language,
    targetLanguage: params.targetLanguage ?? undefined,
    template: fillStageRules({ stage: params.stage, template: selectSystemPrompt(params) }),
  });
}

function selectSystemPrompt(params: LessonSpecParams): string {
  return selectPromptVariants({
    template: systemPrompt,
    variants: {
      ...getLessonKindVariants(params),
      ...getNoviceVariants(params),
      curriculum: Boolean(params.curriculum),
      data: Boolean(params.data?.length),
      exams: (params.exams?.length ?? 0) > 0,
      languageCourse: Boolean(params.targetLanguage),
      material: Boolean(params.material),
      noData: !params.data?.length,
      pictured: params.stage === "children",
      practitioner: Boolean(params.practitioner),
      private: Boolean(params.isPrivate || params.material),
      product: Boolean(params.product),
      readersKnow: Boolean(params.readersKnow),
      shortAnswers: Boolean(params.shortAnswers),
      sources: Boolean(params.sources),
      stage: Boolean(params.stage),
      team: Boolean(params.team),
    },
  });
}

function buildUserPrompt(params: LessonSpecParams): string {
  const templates = params.activityTemplates.map((template) =>
    template.explore
      ? `${template.id} (explorable): ${template.description}`
      : `${template.id}: ${template.description}`,
  );

  const place = {
    country: params.country,
    language: params.language,
    targetLanguage: params.targetLanguage,
  };

  return `
    LANGUAGE: ${getPromptLanguageName({ language: params.language, region: params.country })}
    VERB_FORM: ${getVerbForm(params.language)}
${formatLocalContext({ ...place, shared: !params.isPrivate && !params.material, stage: params.stage })}
    ${formatCast({ ...place, seed: `${params.courseTitle}:${params.lessonTitle}` })}
    LEVEL: ${params.level}
${formatReadersKnow(params.readersKnow)}    COURSE_TITLE: ${params.courseTitle}${params.product ? `\n    ${formatProduct(params.product)}` : ""}
    ${params.team ? `TEAM: ${params.team}\n    ` : ""}CHAPTER_TITLE: ${params.chapterTitle}
${formatLessonLens(params.lens)}${formatLessonCurriculum(params.curriculum)}    LESSON_TITLE: ${params.lessonTitle}
    LESSON_DESCRIPTION: ${params.lessonDescription}
    LESSON_CAN_DO: ${params.lessonCanDo ?? "none"}
    ${formatLessonExams(params.exams)}
    OUTLINE_SKILLS: ${formatList(params.skills ?? [])}
    CHAPTER_LESSONS: ${formatChapterLessons(params.chapterLessons)}
    ACTIVITY_TEMPLATES: ${formatList(templates)}
${formatLessonDocuments({ data: formatDataTables(params.data ?? []), material: params.material, sources: params.sources })}${formatLessonKind(params)}  `;
}

async function planLesson(params: LessonSpecParams) {
  const {
    analytics,
    fallbackModels = defaultFallbackModels,
    model = defaultModel,
    reasoning,
    serviceTier,
    useFallback = true,
  } = params;

  const instructions = buildSystemPrompt(params);
  const userPrompt = buildUserPrompt(params);

  const templateIds = new Set(params.activityTemplates.map((template) => template.id));

  const exploreIds = new Set(
    params.activityTemplates.flatMap((template) => (template.explore ? [template.id] : [])),
  );

  const { provenance, result } = await runObjectTask({
    analytics,
    fallbackModels,
    libraryInput: !params.deepening && !params.lens?.length,
    model,
    reasoning,
    schema: params.curriculum ? curriculumSchema : schema,
    serviceTier,
    systemPrompt: instructions,
    task: "lesson-spec",
    useFallback,
    userPrompt,
  });

  const specs = result.output.lessons.map((raw) =>
    normalizeLessonSpec({ curriculum: params.curriculum, exploreIds, raw, templateIds }),
  );

  const data: LessonSpecResult = { lessons: keepKindSize(params, specs) };

  const trace = result.output.lessons.map(({ practiceFit }) => practiceFit);
  return { data, provenance, systemPrompt: instructions, trace, usage: result.usage, userPrompt };
}

/**
 * A plan that breaks a shape rule is planned once more, and the one with fewer broken rules is
 * kept. Size and pacing are targets the prompt asks for, never checked here: a lesson a little off
 * them beats a second plan, and code can't split one, since it can't write the new lessons' hooks
 * and applications.
 */
export async function generateLessonSpec(params: LessonSpecParams) {
  const findLost = (spec: LessonSpec) => [
    ...findUntaughtParts(spec),
    ...findDroppedSkills({ asked: params.skills ?? [], spec }),
  ];

  const result = await draftAgainWhenFlawed({
    countProblems: ({ data: { lessons } }) =>
      getKindTitleProblem(params, lessons)
        ? Infinity
        : lessons.flatMap((spec) => [
            ...getLessonSpecIssues(spec),
            ...findLost(spec),
            ...findSharedLooks(spec),
          ]).length,
    draft: () => planLesson(params),
  });

  // A part of the official text no screen answers is taught nowhere, so the plan is refused.
  const lost = result.data.lessons.flatMap((spec) => findLost(spec));

  if (lost.length > 0) {
    throw new Error(`The lesson plan leaves out part of the curriculum: ${lost.join("; ")}`);
  }

  const problem = getKindTitleProblem(params, result.data.lessons);

  if (problem) {
    throw new Error(problem);
  }

  return result;
}
