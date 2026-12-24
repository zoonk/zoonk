import { Output, generateText } from "ai";
import "server-only";
import { z } from "zod";
import { formatUntrustedInput } from "../../evaluate/untrusted-input";
import { type AiGenerationContext } from "../../provenance/ai-generation-event";
import { runTaskGeneration } from "../../provenance/run-task-generation";
import { type Reasoning, type ServiceTier, buildProviderOptions } from "../../provider-options";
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
import { type ContentStage, fillStageRules } from "../_utils/stage";
import { getVerbForm } from "../_utils/verb-form";
import { type CourseLevel } from "../curriculum/_utils/course-levels";
import { type ConfirmedDataTable } from "../data-tables/confirmed-data-table";
import activityRules from "./activities.prompt.md";
import { findDroppedSkills, findSharedLooks, findUntaughtParts } from "./lesson-coverage";
import {
  LESSON_SCREEN_KINDS,
  type LessonSpec,
  getDeepeningTitleProblem,
  getLessonSpecIssues,
} from "./lesson-spec-rules";
import specTemplate from "./lesson-spec.prompt.md";
import { LESSON_VISUAL_KINDS } from "./lesson-visuals";
import { normalizeLessonSpec } from "./normalize-lesson-spec";
import { practiceFitSchema } from "./practice-gap";
import quickLessonPrompt from "./quick-lesson.prompt.md";
import {
  SECOND_TAKE_SCREENS,
  type SecondTakeInput,
  formatSecondTake,
  getSecondTakeIssues,
} from "./second-take-rules";
import secondTakePrompt from "./second-take.prompt.md";

const systemPrompt = specTemplate.replace("{{ACTIVITIES}}", () => activityRules.trimEnd());

/**
 * A shared plan is read by many learners, so it takes the planner that keeps the visual a screen
 * needs. On the 22 visual plans (8 Nov 2026), Sol scored 9.16 to Terra's 8.66, and a blind read
 * preferred Sol on 11 and Terra on none: Terra left questions without the diagram, chart or setup
 * they ask about. Terra scored a bit higher on the 24-plan mix (8.76 to 8.52) at 40% of the cost.
 * On 4 plans (11 Nov 2026), Sol scored EN 9.62 and PT 9.27 at $82/1k, Opus 9.08 and 8.35 at
 * $365/1k, and Gemini 4 Carbon 9.08 and 8.00 at $268/1k with a 1,122 s p95; a blind read liked
 * Carbon's richer visuals on 3 of 4 despite its factual and scope flaws. On 14 plans, 12 of them
 * visual (18 Nov 2026), GPT-6.2 Sol tied 6.1 Sol's score (9.16 to 9.14) at about half the wait (p50
 * 41 s against 82 s) and $42/1k against $48/1k, but a blind read of 16 plans preferred 6.1 Sol 10
 * to 3: 6.2 Sol left a lobe unnamed on its own screen, a compound-interest lesson without a balance
 * table and a molecule explanation without a picture. Gemini 4 Hydrogen scored 8.57 at $181/1k. On
 * the same 14 plans x 2 runs (2 Dec 2026, lesson-spec/neon-vs-sol-2-dec), Gemini 4 Neon cost $401/1k
 * against Sol's $49/1k (p50 220 s against 73 s), and the key solve flagged 18 of its 28 plans (false
 * facts, questions with no right option) against Sol's 2; Amazon Ergo 1.0 cost $65/1k. On the 26
 * visual plans x 2 runs (11 Dec 2026, lesson-spec/astra-6-3-visual), GPT-6.3 Astra had 1 run with a
 * wrong key to Sol's 4 and no visual misses, at $114/1k against $49/1k (p50 30 s against 80 s for
 * a plan made ahead). The lesson reviewer checks keys downstream, so the keys it saves don't pay
 * for twice the cost. Opus 5.6 split 3 plans with 5.5 (1 to 1, 1 unresolved) with one flawed key to
 * its two, at the same cost (22 Dec 2026, `opus-5-6`). A learner's own lesson is planned with its scope's models.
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

const deepeningSchema = z.object({ lessons: z.array(lessonSchema).length(1) });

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

const secondTakeSchema = z.object({
  lessons: z.array(z.object({ opensOn: z.number().int(), ...lessonSchema.shape })),
});

type ActivityTemplateOption = { id: string; description: string; explore: boolean };

export type LessonSpecParams = {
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
  deepening?: {
    anchor: { title: string; description: string; canDo?: string; ideas: string[] };
    objective: string;
  };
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
  /** One short lesson summing up a skill's core ideas, which is never split. */
  quick?: boolean;
  /** The skill taught again another way, for learners who keep missing it after its lesson. */
  secondTake?: SecondTakeInput;
  model?: string;
  fallbackModels?: readonly string[];
  serviceTier?: ServiceTier;
  useFallback?: boolean;
  reasoning?: Reasoning;
  analytics?: AiGenerationContext;
};

/** Several when the planner split a lesson that didn't fit; a quick one or a second take never is. */
type LessonSpecResult = { lessons: LessonSpec[] };

function formatList(items: readonly string[]): string {
  return items.length === 0 ? "none" : items.map((item) => `\n- ${item}`).join("");
}

function buildSystemPrompt(params: LessonSpecParams): string {
  return fillPromptLanguages({
    learnerLanguage: params.language,
    targetLanguage: params.targetLanguage ?? undefined,
    template: fillStageRules({ stage: params.stage, template: selectSystemPrompt(params) }),
  });
}

function selectSystemPrompt(params: LessonSpecParams): string {
  const prompt = selectPromptVariants({
    template: params.secondTake ? `${systemPrompt}\n${secondTakePrompt}` : systemPrompt,
    variants: {
      ...getNoviceVariants(params),
      curriculum: Boolean(params.curriculum),
      data: Boolean(params.data?.length),
      deepening: Boolean(params.deepening),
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

  if (params.secondTake) {
    const screens = `${SECOND_TAKE_SCREENS.min} to ${SECOND_TAKE_SCREENS.max}`;
    return prompt.replaceAll("{{SECOND_TAKE_SCREENS}}", screens);
  }

  return params.quick ? `${prompt}\n${quickLessonPrompt}` : prompt;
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
${formatLessonDocuments({ data: formatDataTables(params.data ?? []), material: params.material, sources: params.sources })}${params.secondTake ? formatSecondTake(params.secondTake) : ""}${params.deepening ? `\n${formatUntrustedInput({ ALREADY_TAUGHT: JSON.stringify(params.deepening.anchor), OBJECTIVE: params.deepening.objective })}` : ""}  `;
}

function getOutputSchema(params: LessonSpecParams) {
  if (params.curriculum) {
    return curriculumSchema;
  }

  if (params.deepening) {
    return deepeningSchema;
  }

  return params.secondTake ? secondTakeSchema : schema;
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
  const providerOptions = buildProviderOptions({ fallbackModels, model, serviceTier, useFallback });
  const templateIds = new Set(params.activityTemplates.map((template) => template.id));

  const exploreIds = new Set(
    params.activityTemplates.flatMap((template) => (template.explore ? [template.id] : [])),
  );

  const outputSchema = getOutputSchema(params);

  const { provenance, result } = await runTaskGeneration({
    analytics,
    generate: () =>
      generateText({
        instructions,
        model,
        output: Output.object({ schema: outputSchema }),
        prompt: userPrompt,
        providerOptions,
        reasoning,
      }),
    libraryInput: !params.deepening && !params.lens?.length,
    systemPrompt: instructions,
    task: "lesson-spec",
  });

  const specs = result.output.lessons.map((raw) =>
    normalizeLessonSpec({ curriculum: params.curriculum, exploreIds, raw, templateIds }),
  );

  // A quick lesson or a second take is a single short lesson, so a plan split in two keeps the first.
  const lessons = params.quick || params.secondTake ? specs.slice(0, 1) : specs;

  const data: LessonSpecResult = { lessons };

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
  const { deepening, secondTake } = params;

  function titleProblem({ lessons }: LessonSpecResult) {
    const [lesson] = lessons;

    return deepening && lesson
      ? getDeepeningTitleProblem({ anchorTitle: deepening.anchor.title, title: lesson.title })
      : null;
  }

  const findLost = (spec: LessonSpec) => [
    ...findUntaughtParts(spec),
    ...findDroppedSkills({ asked: params.skills ?? [], spec }),
  ];

  const result = await draftAgainWhenFlawed({
    countProblems: ({ data }) =>
      titleProblem(data)
        ? Infinity
        : data.lessons.flatMap((spec) => [
            ...getLessonSpecIssues(spec),
            ...findLost(spec),
            ...findSharedLooks(spec),
            ...(secondTake
              ? getSecondTakeIssues({ language: params.language, secondTake, spec })
              : []),
          ]).length,
    draft: () => planLesson(params),
  });

  // A part of the official text no screen answers is taught nowhere, so the plan is refused.
  const lost = result.data.lessons.flatMap((spec) => findLost(spec));

  if (lost.length > 0) {
    throw new Error(`The lesson plan leaves out part of the curriculum: ${lost.join("; ")}`);
  }

  const problem = titleProblem(result.data);

  if (problem) {
    throw new Error(problem);
  }

  return result;
}
