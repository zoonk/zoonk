import "server-only";
import { isOccasionPurpose } from "@zoonk/utils/goal-purpose";
import { z } from "zod";
import { fillPromptLanguages } from "../_utils/prompt-language";
import { selectPromptVariants } from "../_utils/prompt-variants";
import { runObjectTask } from "../_utils/run-object-task";
import { buildsBoundedPath } from "./_utils/bounded-path";
import { toChapterSchema } from "./_utils/course-outline-schema";
import { courseSchema } from "./_utils/graph-courses";
import { normalizeDraft } from "./_utils/graph-drafts";
import { normalizeCourseOutline } from "./_utils/normalize-course-outline";
import promptTemplate from "./goal-opening.prompt.md";
import { countReadingChapters, withLanguageCourseRules } from "./language-course-rules";
import {
  type SkillGraphParams,
  formatGoalPrompt,
  skillGraphFallbackModels,
  skillGraphModel,
  skillSchema,
} from "./skill-graph-calls";

function toSchema(params: GoalOpeningParams) {
  return z.object({
    chapter: toChapterSchema({
      readingChapters: toReadingChapters(params),
      scene: params.goalKind === "language",
    }),
    course: courseSchema,
    skill: skillSchema.omit({
      examWeight: true,
      outcome: true,
      phase: true,
      prerequisites: true,
      topics: true,
    }),
  });
}

type OpeningKind =
  | { goalKind?: "learn" }
  /** A language opens on its band's first situation, in the band the learner starts in. */
  | { courseLevel: CourseLevel; goalKind: "language"; targetLanguage: string };

export type GoalOpeningParams = Omit<
  SkillGraphParams,
  | "courseLevel"
  | "examBlueprint"
  | "findLibrarySkills"
  | "goalKind"
  | "lessonBudget"
  | "librarySkills"
  | "onSkillNamed"
  | "targetLanguage"
> &
  OpeningKind & {
    courseLevel?: CourseLevel;
    /** Only when the prompt holds no learner's words: a shared goal's general form. */
    libraryInput?: boolean;
  };

type CourseLevel = NonNullable<SkillGraphParams["courseLevel"]>;

function toReadingChapters(params: GoalOpeningParams): number {
  return params.goalKind === "language"
    ? countReadingChapters({ ...params, level: params.courseLevel })
    : 0;
}

/** A language's opening sits in the band the learner starts in, whatever band the call named. */
function toOpening(raw: z.infer<ReturnType<typeof toSchema>>, params: GoalOpeningParams) {
  const language = params.goalKind === "language";
  const level = language ? params.courseLevel : raw.skill.level;

  const { data: graph } = normalizeDraft({
    params: { goalKind: language ? "language" : "learn" },
    raw: {
      courses: [language ? { ...raw.course, countrySpecific: false, levels: [level] } : raw.course],
      phases: [{ milestone: "", title: "" }],
      skills: [{ ...raw.skill, level, outcome: false, phase: 1, prerequisites: [], topics: [] }],
    },
  });

  const [skill] = graph.skills;

  const [chapter] = normalizeCourseOutline({
    level: skill?.level ?? raw.skill.level,
    raw: { chapters: [{ ...raw.chapter, skillKeys: skill ? [skill.key] : [] }] },
    readingChapters: toReadingChapters(params),
    requiredSkillKeys: skill ? [skill.key] : [],
  }).chapters;

  if (!skill || !chapter) {
    throw new Error("The goal's opening has no skill or no chapter with lessons.");
  }

  // The chapter is the whole situation, so the plan never cuts a lesson of it or waits for more.
  const parts = chapter.lessons.filter((lesson) => !lesson.reading).length;
  const sized = language ? { ...skill, estimatedLessons: parts } : skill;

  return { chapter, graph: { ...graph, skills: [sized] }, skill: sized };
}

function buildSystemPrompt(params: GoalOpeningParams): string {
  const language = params.goalKind === "language";
  const bounded = !language && buildsBoundedPath({ ...params, goalKind: "learn" });

  const rules = withLanguageCourseRules({
    levels: params.goalKind === "language" ? [params.courseLevel] : [],
    readingChapters: toReadingChapters(params),
    template: promptTemplate,
    writes: "opening",
  });

  const template = selectPromptVariants({
    template: rules.template,
    variants: {
      ...rules.variants,
      bounded,
      field: !language && !bounded,
      language,
      learn: !language,
      material: Boolean(params.hasMaterial),
      occasion: bounded && isOccasionPurpose(params.purpose),
      practitioner: Boolean(params.practitioner),
      product: Boolean(params.product),
    },
  });

  return fillPromptLanguages({
    learnerLanguage: params.language,
    targetLanguage: language ? params.targetLanguage : undefined,
    template,
  });
}

function buildUserPrompt(params: GoalOpeningParams): string {
  if (params.goalKind !== "language") {
    return formatGoalPrompt({ ...params, goalKind: "learn" });
  }

  const goal = formatGoalPrompt({ ...params, courseLevel: undefined, goalKind: "language" });
  return `\n    COURSE_LEVEL: ${params.courseLevel}${goal}`;
}

/**
 * A learn or language goal's first skill, its course and that skill's first chapter, from the same
 * facts the skill graph reads, so the learner's first lesson can be written before the graph is.
 */
export async function generateGoalOpening(params: GoalOpeningParams) {
  // The skill graph's models, so the opening reads like the path it starts.
  const { analytics, model = skillGraphModel, reasoning, serviceTier, useFallback = true } = params;

  const systemPrompt = buildSystemPrompt(params);
  const userPrompt = buildUserPrompt(params);

  const { provenance, result } = await runObjectTask({
    analytics,
    fallbackModels: skillGraphFallbackModels,
    libraryInput: Boolean(params.libraryInput),
    model,
    reasoning,
    schema: toSchema(params),
    serviceTier,
    systemPrompt,
    task: "goal-opening",
    useFallback,
    userPrompt,
  });

  return {
    data: toOpening(result.output, params),
    provenance,
    systemPrompt,
    usage: result.usage,
    userPrompt,
  };
}
