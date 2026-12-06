import "server-only";
import { Output, generateText, streamText } from "ai";
import { z } from "zod";
import { formatUntrustedInput } from "../../evaluate/untrusted-input";
import { type AiGenerationContext } from "../../provenance/ai-generation-event";
import { runTaskGeneration, streamTaskGeneration } from "../../provenance/run-task-generation";
import { type Reasoning, type ServiceTier, buildProviderOptions } from "../../provider-options";
import { draftAgainWhenFlawed } from "../_utils/draft-again";
import { failFilteredAnswer, failUnfinishedAnswer } from "../_utils/filtered-answer";
import { formatLocalContext } from "../_utils/language-context";
import { type LessonExam, formatLessonExams } from "../_utils/lesson-exams";
import { type PromptProduct, formatProduct } from "../_utils/product";
import { getPromptLanguageName } from "../_utils/prompt-language";
import { selectPromptVariants } from "../_utils/prompt-variants";
import { getVerbForm } from "../_utils/verb-form";
import { type CourseLevel } from "./_utils/course-levels";
import { chapterSchema } from "./_utils/course-outline-schema";
import { type CourseOutline, normalizeCourseOutline } from "./_utils/normalize-course-outline";
import {
  type MixedAreaChapter,
  type OutlineAreaSkill,
  findMixedAreaChapters,
} from "./_utils/outline-areas";
import { readStreamedChapter } from "./_utils/streamed-chapter";
import template from "./course-outline.prompt.md";

/**
 * Shared courses are reused, so coverage is worth paying for: on 20 cases (8 Nov 2026), Terra
 * scored 9.22 (EN 9.51, PT 9.12) at $32.24/1k and covered every required area, where Luna (8.86,
 * $2.62/1k) left four ENEM extensions out. Haiku 5.5 scored 8.64. Gemini 4 Hydrogen scored 9.12 to
 * Terra's 9.42 at $115/1k against $34/1k (18 Nov 2026). Amazon Ergo 1.0 scored 8.61 to Terra's 9.01
 * on 10 cases (2 Dec 2026) at $84/1k against $33/1k, reasoning ~19k tokens whatever level we set.
 */
const defaultModel = "openai/gpt-6.1-terra";
const fallbackModels = ["openai/gpt-6-luna", "anthropic/claude-haiku-5.5"] as const;

const schema = z.object({ chapters: z.array(chapterSchema) });

type RequiredSkill = {
  key: string;
  name: string;
  description: string;
  /** With `MATERIAL`, the outline keeps to the plan's lessons for it. */
  lessons?: number;
  /** An exam's subject, which its chapter keeps to. */
  area?: string | null;
};

type ExtendSkill = RequiredSkill & {
  chapters: { lessons: string[]; title: string }[];
  lessons: number;
};

export type CourseOutlineParams = {
  practitioner?: boolean;
  language: string;
  /** The country the course is set in; null is the language's own. */
  country: string | null;
  /** A language course's: it happens where this language is spoken, whatever `country` says. */
  targetLanguage?: string | null;
  courseTitle: string;
  level: CourseLevel;
  requiredSkills?: RequiredSkill[];
  extendSkills?: ExtendSkill[];
  otherLevelChapters?: string[];
  taughtElsewhere?: string[];
  /** For an exam answered without tools: the skills are taught as it asks them, without tools. */
  withoutTools?: boolean;
  exams?: LessonExam[];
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

function formatSkillKey(skill: RequiredSkill): string {
  return skill.area ? `${skill.key} [${skill.area}]` : skill.key;
}

function formatRequiredSkills(skills: readonly RequiredSkill[]): string {
  return skills.length === 0
    ? "none"
    : skills
        .map((skill) => {
          const lessons = skill.lessons ? ` (about ${skill.lessons} lessons)` : "";
          return `\n- ${formatSkillKey(skill)}: ${skill.name}. ${skill.description}${lessons}`;
        })
        .join("");
}

function formatExtendSkill(skill: ExtendSkill): string {
  const chapters = skill.chapters
    .map((chapter) => `\n  - ${chapter.title}: ${chapter.lessons.join("; ")}`)
    .join("");

  return `\n- ${formatSkillKey(skill)}: ${skill.name}. ${skill.description}\n  Chapters so far:${chapters}\n  Lessons in the next chapter: ${skill.lessons}`;
}

function formatExtendSkills(skills: readonly ExtendSkill[]): string {
  return skills.length === 0 ? "none" : skills.map((skill) => formatExtendSkill(skill)).join("");
}

function formatTitles(titles: readonly string[]): string {
  return titles.length === 0 ? "none" : titles.map((title) => `\n- ${title}`).join("");
}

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
    examSkills: exams || withoutTools,
    exams,
    extend: Boolean(params.extendSkills?.length),
    languageCourse: Boolean(params.targetLanguage),
    material: Boolean(params.material),
    practitioner: Boolean(params.practitioner),
    product: Boolean(params.product),
    whatsNew: Boolean(params.whatsNew),
    withoutTools,
  };
}

function buildSystemPrompt(params: CourseOutlineParams, redraft = false): string {
  return selectPromptVariants({ template, variants: { ...toPromptVariants(params), redraft } });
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

function buildUserPrompt(
  params: CourseOutlineParams,
  mixed: readonly MixedAreaChapter[] = [],
): string {
  return `
${formatBandInputs(params)}${mixed.length > 0 ? `\n    MIXED_AREA_CHAPTERS: ${formatMixedAreaChapters(mixed)}` : ""}

${formatLocalContext({ country: params.country, language: params.language, targetLanguage: params.targetLanguage })}
${params.material ? `\n${formatUntrustedInput({ MATERIAL: params.material })}` : ""}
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
  const providerOptions = buildProviderOptions({ fallbackModels, model, serviceTier, useFallback });
  const skillAreas = toSkillAreas(params);

  const { provenance, result } = await runTaskGeneration({
    analytics,
    generate: () =>
      failUnfinishedAnswer(
        generateText({
          instructions: systemPrompt,
          model,
          output: Output.object({ schema }),
          prompt: userPrompt,
          providerOptions,
          reasoning,
        }),
      ),
    libraryInput: true,
    systemPrompt,
    task: "course-outline",
  });

  failFilteredAnswer(result);

  const data: CourseOutline = normalizeCourseOutline({
    level: params.level,
    raw: result.output,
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
  const skillAreas = toSkillAreas(params);
  const earlyChapter = Promise.withResolvers<Omit<StreamedChapter, "provenance"> | null>();

  const run = streamTaskGeneration({
    analytics,
    model,
    stream: () =>
      streamText({
        instructions: systemPrompt,
        model,
        output: Output.object({ schema }),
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
        requiredSkillKeys,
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
