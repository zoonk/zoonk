import { type GoalPurpose } from "@zoonk/utils/goal-purpose";
import "server-only";
import { Output, streamText } from "ai";
import { z } from "zod";
import { formatUntrustedInput } from "../../evaluate/untrusted-input";
import { type AiGenerationContext } from "../../provenance/ai-generation-event";
import { runTaskGeneration } from "../../provenance/run-task-generation";
import { type TaskProvenance } from "../../provenance/task-provenance";
import { type Reasoning, type ServiceTier, buildProviderOptions } from "../../provider-options";
import { pieceForEachObject } from "../_utils/answer-pieces";
import { getPromptLanguageName } from "../_utils/prompt-language";
import { getVerbForm } from "../_utils/verb-form";
import { buildsBoundedPath, getGraphCourseLevel } from "./_utils/bounded-path";
import { COURSE_LEVELS } from "./_utils/course-levels";
import { courseSchema, graphCourseSchema, toAudienceCourses } from "./_utils/graph-courses";
import { normalizeDraft } from "./_utils/graph-drafts";
import { type GraphFrame, graphFrameSchema, phaseSchema } from "./_utils/graph-frame";
import { type ExamLibrary, type LibraryCourse, formatCoursesPart } from "./_utils/library-skills";
import { formatPlanCourses } from "./_utils/plan-courses";
import { listsBlueprintTopics, writesExamExtras } from "./_utils/skill-graph-extras";
import { type GraphFrameSection, formatSkillsPart } from "./_utils/skill-graph-sections";
import { type OnSkillNamed, finishStreamedPart } from "./_utils/streamed-skill-names";
import { type ExamOutline, formatExamOutline, hasWrittenOptions } from "./exam-outline";
import { buildSkillGraphSystemPrompt } from "./skill-graph-system-prompt";

/**
 * In the `skill-graph` eval, Terra kept foundations of huge goals that the far cheaper Luna
 * dropped. Gemini 4 Hydrogen scored no better at several times the price.
 */
export const skillGraphModel = "openai/gpt-6.1-terra";
export const skillGraphFallbackModels = [
  "openai/gpt-6-luna",
  "anthropic/claude-haiku-5.5",
] as const;

export const skillSchema = z.object({
  area: z.string(),
  course: z.string(),
  description: z.string(),
  estimatedLessons: z.number(),
  examWeight: z.number(),
  key: z.string(),
  level: z.enum(COURSE_LEVELS),
  name: z.string(),
  outcome: z.boolean(),
  phase: z.number(),
  prerequisites: z.array(z.string()),
  topics: z.array(z.string()),
});

const schema = z.object({
  courses: z.array(courseSchema),
  phases: z.array(phaseSchema),
  skills: z.array(skillSchema),
});

function goalSkillSchema(params: Pick<SkillGraphParams, "examBlueprint" | "goalKind">) {
  return skillSchema.omit({
    ...(params.goalKind !== "exam" && { examWeight: true }),
    ...(!listsBlueprintTopics(params) && { topics: true }),
  });
}

/** A skill the call wasn't asked topics for teaches none of a blueprint's. */
function withTopics<TSkill extends object>(
  skills: readonly TSkill[],
): (TSkill & { topics: string[] })[] {
  return skills.map((skill) => ({ topics: [], ...skill }));
}

function sectionSkillsSchema(params: SkillGraphParams) {
  const goalSkill = goalSkillSchema(params);
  const skills = writesExamExtras(params) ? goalSkill.extend({ extra: z.boolean() }) : goalSkill;

  return hasWrittenOptions(params.examBlueprint)
    ? skills.extend({ subject: z.string().nullable() })
    : skills;
}

export { type ExamLibrary, type LibraryCourse, type LibrarySkill } from "./_utils/library-skills";

export type SkillGraphParams = {
  practitioner?: boolean;
  language: string;
  /** The country the goal's content is written for; null is the language's own. */
  country?: string | null;
  /**
   * The learner's words only for their own private course; a shared graph gets the goal's general
   * form (`toScopedGraphPrompt` in core), since it serves other learners.
   */
  goal: string;
  goalKind: "learn" | "exam" | "language";
  purpose?: GoalPurpose;
  /** A learn goal asks for a whole subject, or one bounded thing whose path starts on what it asks. */
  breadth?: "field" | "bounded";
  /** A broad learn goal's one level band; the learner continues to the next as a new goal. */
  courseLevel?: (typeof COURSE_LEVELS)[number];
  ownLevel?: "none" | "basic" | "intermediate" | "advanced";
  context?: string;
  /** The graph's areas and topics are the notice's own, word for word. */
  examBlueprint?: ExamOutline;
  targetLanguage?: string;
  hasMaterial?: boolean;
  /** For a test from the learner's own material days away: the most lessons its days hold. */
  lessonBudget?: number | null;
  /** The branded product the goal is about, and the exact title of the course that teaches it. */
  product?: { brand: string; courseTitle: string; name: string } | null;
  /** A learn goal's first skill, already written and shared: the graph starts with it as given. */
  firstSkill?: {
    course: { key: string; title: string };
    description: string;
    key: string;
    name: string;
  } | null;
  librarySkills?: boolean;
  /** For a shared exam graph: the courses other exams use, so its frame titles disciplines alike. */
  libraryCourses?: readonly LibraryCourse[];
  planCourses?: readonly LibraryCourse[];
  model?: string;
  serviceTier?: ServiceTier;
  useFallback?: boolean;
  reasoning?: Reasoning;
  analytics?: AiGenerationContext;
  /**
   * Each skill's name once the model finished writing it; a redraft or a retry names skills again.
   * A callback that fails is ignored.
   */
  onSkillNamed?: OnSkillNamed;
  /**
   * For an exam graph other exams share: the skills they already use in the frame's courses, read
   * once the frame names them, so the sections reuse those skills instead of cutting them anew.
   */
  findLibrarySkills?: (frame: {
    courses: readonly { countrySpecific: boolean; key: string; title: string }[];
    provenance: TaskProvenance;
  }) => Promise<ExamLibrary>;
};

type GraphPart =
  | { kind: "frame" }
  | {
      frame: GraphFrame;
      kind: "skills";
      library: string | null;
      sections: readonly GraphFrameSection[];
    }
  | { kind: "whole" };

/** Goes after everything every call of the graph shares, so the shared beginning is cached. */
function formatPart({ params, part }: { params: SkillGraphParams; part: GraphPart }): string {
  if (part.kind === "skills") {
    return `SECTION: skills\n${formatSkillsPart(part)}`;
  }

  return formatCoursesPart({ kind: part.kind, libraryCourses: params.libraryCourses });
}

function formatTargetLanguage(params: SkillGraphParams): string | undefined {
  return params.targetLanguage
    ? getPromptLanguageName({ language: params.targetLanguage, userLanguage: params.language })
    : undefined;
}

function formatGoalInputs(params: SkillGraphParams): string {
  const exam = params.goalKind === "exam";
  const courseLevel = getGraphCourseLevel(params);
  const target = formatTargetLanguage(params);

  return [
    `LANGUAGE: ${getPromptLanguageName({ language: params.language })}`,
    `VERB_FORM: ${getVerbForm(params.language)}`,
    `GOAL_KIND: ${params.goalKind}`,
    params.goalKind === "learn" && params.purpose && `PURPOSE: ${params.purpose}`,
    courseLevel && `COURSE_LEVEL: ${courseLevel}`,
    params.ownLevel && `OWN_LEVEL: ${params.ownLevel}`,
    params.goalKind === "language" && target && `TARGET_LANGUAGE: ${target}`,
    params.lessonBudget && `LESSON_BUDGET: ${params.lessonBudget}`,
    params.product && `PRODUCT: ${params.product.name} by ${params.product.brand}`,
    params.product && `PRODUCT_COURSE: ${params.product.courseTitle}`,
    exam && params.examBlueprint && `EXAM_BLUEPRINT: \n${formatExamOutline(params.examBlueprint)}`,
  ]
    .filter(Boolean)
    .map((line) => `    ${line}`)
    .join("\n");
}

function buildUserPrompt({ params, part }: { params: SkillGraphParams; part: GraphPart }): string {
  const { firstSkill } = params;

  const learnerInput = formatUntrustedInput({
    ...(params.context?.trim() && { CONTEXT: params.context.trim() }),
    ...(firstSkill && {
      FIRST_SKILL: JSON.stringify({
        course: firstSkill.course,
        description: firstSkill.description,
        key: firstSkill.key,
        name: firstSkill.name,
      }),
    }),
    GOAL: params.goal,
  });

  const parts = [
    formatGoalInputs(params),
    formatPlanCourses(params.planCourses),
    learnerInput,
    params.goalKind === "exam" && formatPart({ params, part }),
  ].filter(Boolean);

  return `\n${parts.join("\n\n")}\n  `;
}

/** What a call that writes part of a learn goal's path reads about the goal, as the graph reads it. */
export function formatGoalPrompt(params: SkillGraphParams): string {
  return buildUserPrompt({ params, part: { kind: "whole" } });
}

async function writePart<TOutput>({
  params,
  part,
  partSchema,
}: {
  params: SkillGraphParams;
  part: GraphPart;
  partSchema: z.ZodType<TOutput>;
}) {
  const { analytics, model = skillGraphModel, reasoning, serviceTier, useFallback = true } = params;
  const systemPrompt = buildSkillGraphSystemPrompt(params);
  const userPrompt = buildUserPrompt({ params, part });

  const providerOptions = buildProviderOptions({
    fallbackModels: skillGraphFallbackModels,
    model,
    serviceTier,
    useFallback,
  });

  const { provenance, result } = await runTaskGeneration({
    analytics,
    generate: () => {
      // A failed stream rejects with the SDK's `NoOutputGeneratedError`. The provider's error is the
      // real cause, and the SDK's default handler would log it with the learner's prompt.
      const streamErrors: unknown[] = [];

      return finishStreamedPart({
        generation: streamText({
          experimental_transform: pieceForEachObject,
          instructions: systemPrompt,
          model,
          onError: ({ error }) => {
            streamErrors.push(error);
          },
          output: Output.object({ schema: partSchema }),
          prompt: userPrompt,
          providerOptions,
          reasoning,
        }),
        onSkillNamed: params.onSkillNamed,
      }).catch((error: unknown) => {
        throw streamErrors[0] ?? error;
      });
    },
    libraryInput: true,
    systemPrompt,
    task: "skill-graph",
  });

  return { output: result.output, provenance, systemPrompt, usage: result.usage, userPrompt };
}

function wholeSchema(params: SkillGraphParams) {
  const courses = z.array(graphCourseSchema(params));

  if (buildsBoundedPath(params)) {
    return schema.extend({
      courses,
      skills: z.array(goalSkillSchema(params).extend({ supporting: z.boolean() })),
    });
  }

  return schema.extend({ courses, skills: z.array(sectionSkillsSchema(params)) });
}

export async function generateWholeSkillGraph(params: SkillGraphParams) {
  const whole = await writePart({
    params,
    part: { kind: "whole" },
    partSchema: wholeSchema(params),
  });

  const courses = toAudienceCourses({ courses: whole.output.courses, params });

  return {
    ...normalizeDraft({
      params,
      raw: { ...whole.output, courses, skills: withTopics(whole.output.skills) },
    }),
    provenance: whole.provenance,
    systemPrompt: whole.systemPrompt,
    usage: whole.usage,
    userPrompt: whole.userPrompt,
  };
}

export type SkillsPart = Omit<Extract<GraphPart, { kind: "skills" }>, "kind">;

export async function generateSkillGraphFrame(params: SkillGraphParams) {
  const frame = await writePart({
    params,
    part: { kind: "frame" },
    partSchema: graphFrameSchema(params),
  });

  const courses = toAudienceCourses({ courses: frame.output.courses, params });

  return { ...frame, output: { ...frame.output, courses } };
}

export async function generateSkillGraphSection({
  params,
  part,
}: {
  params: SkillGraphParams;
  part: SkillsPart;
}) {
  const skill = sectionSkillsSchema(params);

  const written = await writePart({
    params,
    part: { ...part, kind: "skills" },
    partSchema: z.object({
      skills: z.array(
        part.library === null ? skill : skill.extend({ reuse: z.string().nullable() }),
      ),
    }),
  });

  return { ...written, output: { skills: withTopics(written.output.skills) } };
}
