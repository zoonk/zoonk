import "server-only";
import { Output, streamText } from "ai";
import { formatUntrustedInput } from "../../evaluate/untrusted-input";
import { type AiGenerationContext } from "../../provenance/ai-generation-event";
import { streamTaskGeneration } from "../../provenance/run-task-generation";
import { type Reasoning, type ServiceTier, buildProviderOptions } from "../../provider-options";
import { pieceForEachObject } from "../_utils/answer-pieces";
import { draftAgainWhenFlawed } from "../_utils/draft-again";
import { formatLocalContext } from "../_utils/language-context";
import { type LessonExam, formatLessonExams } from "../_utils/lesson-exams";
import { type PromptProduct, formatProduct } from "../_utils/product";
import { fillPromptLanguages, getPromptLanguageName } from "../_utils/prompt-language";
import { selectPromptVariants } from "../_utils/prompt-variants";
import { runObjectTask } from "../_utils/run-object-task";
import { type ContentStage, fillStageRules } from "../_utils/stage";
import { getVerbForm } from "../_utils/verb-form";
import { type CourseLevel } from "./_utils/course-levels";
import { teachesSituations, toOutlineSchema, toReadingChapters } from "./_utils/language-outline";
import { type CourseOutline, normalizeCourseOutline } from "./_utils/normalize-course-outline";
import {
  type MixedAreaChapter,
  type OutlineAreaSkill,
  findMixedAreaChapters,
} from "./_utils/outline-areas";
import {
  type ExtendSkill,
  type RequiredSkill,
  formatExtendSkills,
  formatRequiredSkills,
  formatTitles,
} from "./_utils/outline-skill-lines";
import { readStreamedChapter } from "./_utils/streamed-chapter";
import template from "./course-outline.prompt.md";
import { withLanguageCourseRules } from "./language-course-rules";

/**
 * Shared courses are reused, so coverage is worth paying for: in its eval, Terra covered every
 * required area, where the far cheaper Luna left some ENEM extensions out and Haiku 5.5 scored
 * lower. Gemini 4 Hydrogen and Amazon Ergo 1.0 scored lower than Terra at several times its price,
 * and Ergo reasons at length whatever level we set.
 */
const defaultModel = "openai/gpt-6.1-terra";
const fallbackModels = ["openai/gpt-6-luna", "anthropic/claude-haiku-5.5"] as const;

export type CourseOutlineParams = {
  readerStage?: ContentStage | null;
  practitioner?: boolean;
  language: string;
  /** The country the course is set in; null is the language's own. */
  country: string | null;
  /** A language course's: it happens where this language is spoken, whatever `country` says. */
  targetLanguage?: string | null;
  courseTitle: string;
  level: CourseLevel;
  /** How many chapters of the band are already written, whose reading lessons these go on from. */
  chaptersBefore?: number;
  requiredSkills?: RequiredSkill[];
  extendSkills?: ExtendSkill[];
  otherLevelChapters?: string[];
  taughtElsewhere?: string[];
  /** For an exam answered without tools: the skills are taught as it asks them, without tools. */
  withoutTools?: boolean;
  exams?: LessonExam[];
  /** What the laws an exam's skills name hold: a long one's table of parts, a short one's text. */
  laws?: { name: string; parts: string }[];
  /** A private course's class material, which the outline teaches exactly instead of the band. */
  material?: string;
  product?: PromptProduct | null;
  /** The title of the one chapter a product's new release adds, teaching `requiredSkills`. */
  whatsNew?: string;
  model?: string;
  serviceTier?: ServiceTier;
  useFallback?: boolean;
  reasoning?: Reasoning;
  analytics?: AiGenerationContext;
};

function toSkillAreas(params: CourseOutlineParams): OutlineAreaSkill[] {
  return [...(params.requiredSkills ?? []), ...(params.extendSkills ?? [])].filter(
    (skill) => skill.area,
  );
}

function formatMixedAreaChapters(mixed: readonly MixedAreaChapter[]): string {
  return mixed
    .map((chapter) => `\n- "${chapter.title}" mixes ${chapter.areas.join(", ")}`)
    .join("");
}

function toPromptVariants(params: CourseOutlineParams) {
  const exams = Boolean(params.exams?.length);
  const withoutTools = Boolean(params.withoutTools);

  return {
    areas: toSkillAreas(params).length > 0,
    examLanguage: Boolean(params.targetLanguage) && !teachesSituations(params),
    examSkills: exams || withoutTools,
    exams,
    extend: Boolean(params.extendSkills?.length),
    languageCourse: teachesSituations(params),
    laws: Boolean(params.laws?.length),
    material: Boolean(params.material),
    practitioner: Boolean(params.practitioner),
    product: Boolean(params.product),
    whatsNew: Boolean(params.whatsNew),
    withoutTools,
  };
}

function buildSystemPrompt(params: CourseOutlineParams, redraft = false): string {
  const rules = withLanguageCourseRules({
    levels: [params.level],
    readingChapters: toReadingChapters(params),
    school: Boolean(params.readerStage),
    template,
    writes: "outline",
  });

  return fillPromptLanguages({
    learnerLanguage: params.language,
    targetLanguage: params.targetLanguage ?? undefined,
    template: fillStageRules({
      stage: params.readerStage,
      template: selectPromptVariants({
        template: rules.template,
        variants: { ...rules.variants, ...toPromptVariants(params), redraft },
      }),
    }),
  });
}

function formatBandInputs(params: CourseOutlineParams): string {
  const variants = toPromptVariants(params);

  return [
    `LANGUAGE: ${getPromptLanguageName({ language: params.language, region: params.country })}`,
    `VERB_FORM: ${getVerbForm(params.language)}`,
    `COURSE_TITLE: ${params.courseTitle}`,
    params.product && formatProduct(params.product),
    `LEVEL: ${params.level}`,
    variants.whatsNew && `WHATS_NEW: ${params.whatsNew}`,
    `REQUIRED_SKILLS: ${formatRequiredSkills(params.requiredSkills ?? [])}`,
    (variants.extend || variants.examSkills) &&
      `EXTEND_SKILLS: ${formatExtendSkills(params.extendSkills ?? [])}`,
    `OTHER_LEVEL_CHAPTERS: ${formatTitles(params.otherLevelChapters ?? [])}`,
    `TAUGHT_ELSEWHERE: ${formatTitles(params.taughtElsewhere ?? [])}`,
    variants.withoutTools && "WITHOUT_TOOLS: yes",
    variants.exams && formatLessonExams(params.exams),
  ]
    .filter(Boolean)
    .map((line) => `    ${line}`)
    .join("\n");
}

function formatCopiedText({ laws = [], material }: CourseOutlineParams): string {
  const fields = {
    ...(laws.length > 0 && {
      LAWS: laws.map(({ name, parts }) => `${name}:\n${parts}`).join("\n\n"),
    }),
    ...(material && { MATERIAL: material }),
  };

  return Object.keys(fields).length > 0 ? `\n${formatUntrustedInput(fields)}` : "";
}

function buildUserPrompt(
  params: CourseOutlineParams,
  mixed: readonly MixedAreaChapter[] = [],
): string {
  return `
${formatBandInputs(params)}${mixed.length > 0 ? `\n    MIXED_AREA_CHAPTERS: ${formatMixedAreaChapters(mixed)}` : ""}

${formatLocalContext({ country: params.country, language: params.language, shared: !params.material, targetLanguage: params.targetLanguage })}
${formatCopiedText(params)}
  `;
}

export async function generateCourseOutline(params: CourseOutlineParams) {
  // A chapter that still mixes areas after code splits what it can is written again once, told
  // which; when the second draft mixes as many, the first stays.
  const kept = await draftAgainWhenFlawed<OutlineDraft>({
    countProblems: (draft) => draft.mixed.length,
    draft: (previous) => draftOutline({ mixed: previous?.mixed ?? [], params }),
  });

  return {
    data: kept.data,
    provenance: kept.provenance,
    systemPrompt: kept.systemPrompt,
    usage: kept.usage,
    userPrompt: kept.userPrompt,
  };
}

type OutlineDraft = Awaited<ReturnType<typeof draftOutline>>;

async function draftOutline({
  mixed,
  params,
}: {
  mixed: readonly MixedAreaChapter[];
  params: CourseOutlineParams;
}) {
  const { analytics, model = defaultModel, reasoning, serviceTier, useFallback = true } = params;
  const systemPrompt = buildSystemPrompt(params, mixed.length > 0);
  const userPrompt = buildUserPrompt(params, mixed);
  const skillAreas = toSkillAreas(params);

  const { provenance, result } = await runObjectTask({
    analytics,
    fallbackModels,
    libraryInput: true,
    model,
    reasoning,
    schema: toOutlineSchema(params),
    serviceTier,
    systemPrompt,
    task: "course-outline",
    useFallback,
    userPrompt,
  });

  const data: CourseOutline = normalizeCourseOutline({
    level: params.level,
    raw: result.output,
    readingChapters: toReadingChapters(params),
    requiredSkillKeys: toRequiredSkillKeys(params),
    skillAreas,
  });

  return {
    data,
    mixed: findMixedAreaChapters({ chapters: data.chapters, skills: skillAreas }),
    provenance,
    systemPrompt,
    usage: result.usage,
    userPrompt,
  };
}

function toRequiredSkillKeys(params: CourseOutlineParams): string[] {
  return [...(params.requiredSkills ?? []), ...(params.extendSkills ?? [])].map(
    (skill) => skill.key,
  );
}

type OutlineChapter = CourseOutline["chapters"][number];

type StreamedChapterProvenance = {
  generatedAt: string;
  model: string;
  promptVersion: string;
  runId: string;
};

type StreamedChapter = {
  before: OutlineChapter[];
  chapter: OutlineChapter;
  provenance: StreamedChapterProvenance;
};

/**
 * The early chapter's provenance names the requested model; the finished one says whether a
 * fallback answered. Chapters that mix areas are never written again: the learner is waiting.
 */
export async function streamCourseOutline<T>({
  isEarlyChapter,
  saveEarlyChapter,
  ...params
}: CourseOutlineParams & {
  isEarlyChapter: (chapter: OutlineChapter) => boolean;
  saveEarlyChapter: (found: StreamedChapter) => Promise<T>;
}) {
  const { analytics, model = defaultModel, reasoning, serviceTier, useFallback = true } = params;
  const systemPrompt = buildSystemPrompt(params);
  const userPrompt = buildUserPrompt(params);
  const requiredSkillKeys = toRequiredSkillKeys(params);
  const readingChapters = toReadingChapters(params);
  const skillAreas = toSkillAreas(params);
  const earlyChapter = Promise.withResolvers<Omit<StreamedChapter, "provenance"> | null>();

  const run = streamTaskGeneration({
    analytics,
    model,
    stream: () =>
      streamText({
        experimental_transform: pieceForEachObject,
        instructions: systemPrompt,
        model,
        output: Output.object({ schema: toOutlineSchema(params) }),
        prompt: userPrompt,
        providerOptions: buildProviderOptions({ fallbackModels, model, serviceTier, useFallback }),
        reasoning,
      }),
    systemPrompt,
    task: "course-outline",
  });

  const { generation } = run;

  const provenance = {
    generatedAt: new Date().toISOString(),
    model,
    promptVersion: run.promptVersion,
    runId: run.runId,
  };

  const finishOutline = async () => {
    for await (const partial of generation.partialOutputStream) {
      const found = readStreamedChapter({
        chapters: partial.chapters,
        isWanted: isEarlyChapter,
        level: params.level,
        readingChapters,
        requiredSkillKeys,
        scene: teachesSituations(params),
        skillAreas,
      });

      if (found) {
        earlyChapter.resolve(found);
      }
    }

    earlyChapter.resolve(null);

    const [output, usage] = await Promise.all([generation.output, generation.usage]);

    return {
      data: normalizeCourseOutline({
        level: params.level,
        raw: output,
        readingChapters,
        requiredSkillKeys,
        skillAreas,
      }),
      provenance: await run.provenance,
      usage,
    };
  };

  const saveEarly = async (): Promise<T | null> => {
    const found = await earlyChapter.promise;
    return found ? saveEarlyChapter({ ...found, provenance }) : null;
  };

  // oxlint-disable-next-line zoonk/no-silent-catch -- Both rejections are thrown below, once the early chapter's save settles.
  const [outline, early] = await Promise.allSettled([
    finishOutline().finally(() => earlyChapter.resolve(null)),
    saveEarly(),
  ]);

  if (outline.status === "rejected") {
    throw outline.reason;
  }

  if (early.status === "rejected") {
    throw early.reason;
  }

  return { ...outline.value, early: early.value, systemPrompt, userPrompt };
}
