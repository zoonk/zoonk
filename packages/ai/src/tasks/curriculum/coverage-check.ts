import "server-only";
import { z } from "zod";
import { formatUntrustedInput } from "../../evaluate/untrusted-input";
import { type AiGenerationContext } from "../../provenance/ai-generation-event";
import { type Reasoning, type ServiceTier } from "../../provider-options";
import { getPromptLanguageName, getPromptVarietyName } from "../_utils/prompt-language";
import { selectPromptVariants } from "../_utils/prompt-variants";
import { runObjectTask } from "../_utils/run-object-task";
import { getVerbForm } from "../_utils/verb-form";
import { type COURSE_LEVELS } from "./_utils/course-levels";
import {
  type CoverageReference,
  type ExamWeightChange,
  type MissingSkill,
  type SkillPlacement,
  normalizeCoverage,
  normalizeExamWeights,
  normalizePlacements,
} from "./_utils/normalize-coverage";
import template from "./coverage-check.prompt.md";
import {
  type ExamOutline,
  findUncoveredTopics,
  formatExamOutline,
  getTopicId,
} from "./exam-outline";

/**
 * In the `coverage-check` eval, Sonnet 5.5 found every gap and left alone exam weights the notice
 * didn't support, where Terra missed a gap (8 Nov 2026). Haiku 5.5 stays out for changing such
 * weights (2 Dec 2026), and Gemini Helium was right in 29 of 30 runs (22 Dec 2026).
 */
const defaultModel = "anthropic/claude-sonnet-5.5";
const fallbackModels = ["openai/gpt-6.1-terra", "google/gemini-helium"] as const;

const examWeightsSchema = z.array(z.object({ examWeight: z.number(), key: z.string() }));

const noticeSkillSchema = z.object({
  area: z.string(),
  course: z.string(),
  description: z.string(),
  estimatedLessons: z.number(),
  examWeight: z.number(),
  name: z.string(),
  prerequisites: z.array(z.string()),
  syllabusLine: z.string(),
  topics: z.array(z.string()),
});

const examSkillSchema = noticeSkillSchema.omit({ area: true, topics: true });

const schema = z.object({ missing: z.array(examSkillSchema.omit({ examWeight: true })) });

const examSchema = z.object({ examWeights: examWeightsSchema, missing: z.array(examSkillSchema) });

const noticeSchema = z.object({
  examWeights: examWeightsSchema,
  missing: z.array(noticeSkillSchema),
  placements: z.array(z.object({ area: z.string(), key: z.string(), topics: z.array(z.string()) })),
});

type RawCoverage = {
  examWeights?: ExamWeightChange[];
  missing: {
    area?: string;
    course: string;
    description: string;
    estimatedLessons: number;
    examWeight?: number | null;
    name: string;
    prerequisites: string[];
    syllabusLine: string;
    topics?: string[];
  }[];
  placements?: SkillPlacement[];
};

type CoverageSkill = {
  key: string;
  name: string;
  description: string;
  /** The graph's own sizes, so a missing skill is sized like its neighbors. */
  estimatedLessons?: number;
  examWeight?: number | null;
  area?: string | null;
  topics?: string[];
};

export type CoverageCheckParams = {
  language: string;
  /** The country the goal's content is written for; null is the language's own. */
  country?: string | null;
  goal: string;
  goalKind: "exam" | "language" | "learn";
  /** A broad learn goal's one level band, the same one its graph was written up to. */
  courseLevel?: (typeof COURSE_LEVELS)[number];
  /** The graph's courses: a missing skill goes in the course of its own discipline. */
  courses: { key: string; title: string; countrySpecific?: boolean }[];
  skills: CoverageSkill[];
  references: CoverageReference[];
  /**
   * Every skill is placed in its subjects and topics, and every topic no skill teaches gets one.
   */
  examOutline?: ExamOutline;
  model?: string;
  serviceTier?: ServiceTier;
  useFallback?: boolean;
  reasoning?: Reasoning;
  analytics?: AiGenerationContext;
};

type CoverageCheckResult = {
  examWeights: ExamWeightChange[];
  missing: MissingSkill[];
  placements: SkillPlacement[];
};

function formatPlace({ outline, skill }: { outline: ExamOutline; skill: CoverageSkill }): string {
  const topics = (skill.topics ?? []).flatMap(
    (topic) => getTopicId({ outline, subject: skill.area ?? "", topic }) ?? [],
  );

  return ` [area: ${skill.area || "none"}; topics: ${topics.join(", ") || "none"}]`;
}

function formatSkill({ outline, skill }: { outline?: ExamOutline; skill: CoverageSkill }): string {
  const line = `- ${skill.key}: ${skill.name}. ${skill.description}`;
  const lessons = skill.estimatedLessons;
  const size = typeof lessons === "number" ? ` (${lessons} lessons)` : "";
  const place = outline ? formatPlace({ outline, skill }) : "";
  const weight = typeof skill.examWeight === "number" ? ` (exam weight ${skill.examWeight})` : "";

  return `${line}${size}${place}${weight}`;
}

function getNoticeOutline(params: CoverageCheckParams): ExamOutline | undefined {
  return params.goalKind === "exam" ? params.examOutline : undefined;
}

function getCourseLevel(params: CoverageCheckParams) {
  return params.goalKind === "learn" ? params.courseLevel : undefined;
}

/** How the goal's country writes its language, for the skills a country's own course gets. */
function getVariety(params: CoverageCheckParams): string | null {
  return getPromptVarietyName({ language: params.language, region: params.country });
}

function formatCourse(
  course: CoverageCheckParams["courses"][number],
  variety: string | null,
): string {
  const country = variety && course.countrySpecific ? " (country)" : "";
  return `- ${course.key}: ${course.title}${country}`;
}

function toPromptVariants(params: CoverageCheckParams) {
  return {
    courseLevel: Boolean(getCourseLevel(params)),
    exam: params.goalKind === "exam",
    notice: Boolean(getNoticeOutline(params)),
    variety: Boolean(getVariety(params)),
  };
}

function getSchema(params: CoverageCheckParams): z.ZodType<RawCoverage> {
  const variants = toPromptVariants(params);

  if (variants.notice) {
    return noticeSchema;
  }

  return variants.exam ? examSchema : schema;
}

function formatUncovered(params: CoverageCheckParams): string {
  const outline = getNoticeOutline(params);

  if (!outline) {
    return "";
  }

  const uncovered = findUncoveredTopics({
    outline,
    skills: params.skills.map((skill) => ({
      area: skill.area ?? null,
      topics: skill.topics ?? [],
    })),
  }).map((item) => `- ${getTopicId({ outline, ...item })} ${item.topic}`);

  return `
    EXAM_NOTICE:
${formatExamOutline(outline)}

    UNCOVERED_TOPICS:
${uncovered.join("\n") || "none"}
`;
}

function buildUserPrompt(params: CoverageCheckParams): string {
  const outline = getNoticeOutline(params);

  const untrusted = formatUntrustedInput({
    GOAL: params.goal,
    ...Object.fromEntries(
      params.references.map((reference, index) => [
        `REFERENCE_${index + 1}`,
        `${reference.title}\n\n${reference.text}`,
      ]),
    ),
  });

  const courseLevel = getCourseLevel(params);
  const variety = getVariety(params);

  return `
    LANGUAGE: ${getPromptLanguageName({ language: params.language })}${variety ? `\n    VARIETY: ${variety}` : ""}
    VERB_FORM: ${getVerbForm(params.language)}
    GOAL_KIND: ${params.goalKind}${courseLevel ? `\n    COURSE_LEVEL: ${courseLevel}` : ""}
    COURSES:
${params.courses.map((course) => formatCourse(course, variety)).join("\n")}
    SKILLS:
${params.skills.map((skill) => formatSkill({ outline, skill })).join("\n")}
${formatUncovered(params)}
${untrusted}
  `;
}

export async function checkCoverage(params: CoverageCheckParams) {
  const { analytics, model = defaultModel, reasoning, serviceTier, useFallback = true } = params;
  const systemPrompt = selectPromptVariants({ template, variants: toPromptVariants(params) });
  const userPrompt = buildUserPrompt(params);

  const { provenance, result } = await runObjectTask({
    analytics,
    fallbackModels,
    libraryInput: true,
    model,
    reasoning,
    schema: getSchema(params),
    serviceTier,
    systemPrompt,
    task: "coverage-check",
    useFallback,
    userPrompt,
  });

  const exam = params.goalKind === "exam";
  const outline = getNoticeOutline(params);

  const data: CoverageCheckResult = {
    examWeights: normalizeExamWeights({
      changes: result.output.examWeights ?? [],
      exam,
      graphSkills: params.skills,
    }),
    missing: normalizeCoverage({
      exam,
      graphSkills: params.skills,
      missing: result.output.missing.map((skill) => ({
        area: "",
        examWeight: null,
        topics: [],
        ...skill,
      })),
      outline,
      references: params.references,
    }),
    placements: normalizePlacements({
      graphSkills: params.skills,
      outline,
      placements: result.output.placements ?? [],
    }),
  };

  return { data, provenance, systemPrompt, usage: result.usage, userPrompt };
}
