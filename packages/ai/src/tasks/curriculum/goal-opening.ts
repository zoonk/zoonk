import "server-only";
import { isOccasionPurpose } from "@zoonk/utils/goal-purpose";
import { Output, generateText } from "ai";
import { z } from "zod";
import { runTaskGeneration } from "../../provenance/run-task-generation";
import { buildProviderOptions } from "../../provider-options";
import { fillPromptLanguages } from "../_utils/prompt-language";
import { selectPromptVariants } from "../_utils/prompt-variants";
import { buildsBoundedPath } from "./_utils/bounded-path";
import { chapterSchema } from "./_utils/course-outline-schema";
import { courseSchema } from "./_utils/graph-courses";
import { normalizeDraft } from "./_utils/graph-drafts";
import { normalizeCourseOutline } from "./_utils/normalize-course-outline";
import promptTemplate from "./goal-opening.prompt.md";
import {
  type SkillGraphParams,
  formatGoalPrompt,
  skillGraphFallbackModels,
  skillGraphModel,
  skillSchema,
} from "./skill-graph-calls";

const schema = z.object({
  chapter: chapterSchema,
  course: courseSchema,
  skill: skillSchema.omit({
    examWeight: true,
    outcome: true,
    phase: true,
    prerequisites: true,
    topics: true,
  }),
});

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

/** A language's opening sits in the band the learner starts in, whatever band the call named. */
function toOpening(raw: z.infer<typeof schema>, params: GoalOpeningParams) {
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
    requiredSkillKeys: skill ? [skill.key] : [],
  }).chapters;

  if (!skill || !chapter) {
    throw new Error("The goal's opening has no skill or no chapter with lessons.");
  }

  return { chapter, graph, skill };
}

function buildSystemPrompt(params: GoalOpeningParams): string {
  const language = params.goalKind === "language";
  const bounded = !language && buildsBoundedPath({ ...params, goalKind: "learn" });

  const template = selectPromptVariants({
    template: promptTemplate,
    variants: {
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

  const providerOptions = buildProviderOptions({
    fallbackModels: skillGraphFallbackModels,
    model,
    serviceTier,
    useFallback,
  });

  const { provenance, result } = await runTaskGeneration({
    analytics,
    generate: () =>
      generateText({
        instructions: systemPrompt,
        model,
        output: Output.object({ schema }),
        prompt: userPrompt,
        providerOptions,
        reasoning,
      }),
    libraryInput: Boolean(params.libraryInput),
    systemPrompt,
    task: "goal-opening",
  });

  return {
    data: toOpening(result.output, params),
    provenance,
    systemPrompt,
    usage: result.usage,
    userPrompt,
  };
}
