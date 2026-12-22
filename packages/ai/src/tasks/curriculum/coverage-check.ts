import "server-only";
import { Output, generateText } from "ai";
import { z } from "zod";
import { formatUntrustedInput } from "../../evaluate/untrusted-input";
import { type AiGenerationContext } from "../../provenance/ai-generation-event";
import { runTaskGeneration } from "../../provenance/run-task-generation";
import { type Reasoning, type ServiceTier, buildProviderOptions } from "../../provider-options";
import { getPromptLanguageName, getPromptVarietyName } from "../_utils/prompt-language";
import { selectPromptVariants } from "../_utils/prompt-variants";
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
 * On 10 cases (8 Nov 2026), Sonnet 5.5 found every gap at $7.67/1k and 6.46 s p95 and left alone
 * exam weights the notice didn't support, and Terra (9.93) missed a planted gap. On 18 Nov 2026
 * Gemini 4 Hydrogen tied Sonnet 5.5 at 10.00 for $12.23/1k against $7.05/1k; GPT-6.2 Sol scored
 * 9.97 at $4.30/1k but twice flagged a topic the course already covered. On 13 cases x 2 runs (2 Dec
 * 2026), Sonnet scored 9.99 at $8.22/1k (9.5 s p95). Gemini 4 Neon scored 10.00 on all 26 runs at
 * $39/1k (32 s p95), so it took the last place from Haiku 5.5, which shares Sonnet's provider
 * and changed four exam weights a notice gave no basis for. Amazon Ergo 1.0 scored 9.94 at $8.35/1k
 * and made the same kind of change. Gemini Helium was right in 29 of 30 runs at $38/1k and 8 s p50,
 * against $105/1k and 15 s for Neon, right in all 15 (22 Dec 2026).
 */
const defaultModel = "anthropic/claude-sonnet-5.5";
const fallbackModels = ["openai/gpt-6.1-terra", "google/gemini-helium"] as const;

const examWeightsSchema = z.array(z.object({ examWeight: z.number(), key: z.string() }));

const schema = z.object({
  missing: z.array(
    z.object({
      course: z.string(),
      description: z.string(),
      estimatedLessons: z.number(),
      name: z.string(),
      prerequisites: z.array(z.string()),
      syllabusLine: z.string(),
    }),
  ),
});

const examSchema = z.object({
  examWeights: examWeightsSchema,
  missing: z.array(
    z.object({
      course: z.string(),
      description: z.string(),
      estimatedLessons: z.number(),
      examWeight: z.number(),
      name: z.string(),
      prerequisites: z.array(z.string()),
      syllabusLine: z.string(),
    }),
  ),
});

const noticeSchema = z.object({
  examWeights: examWeightsSchema,
  missing: z.array(
    z.object({
      area: z.string(),
      course: z.string(),
      description: z.string(),
      estimatedLessons: z.number(),
      examWeight: z.number(),
      name: z.string(),
      prerequisites: z.array(z.string()),
      syllabusLine: z.string(),
      topics: z.array(z.string()),
    }),
  ),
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
  const providerOptions = buildProviderOptions({ fallbackModels, model, serviceTier, useFallback });

  const { provenance, result } = await runTaskGeneration({
    analytics,
    generate: () =>
      generateText({
        instructions: systemPrompt,
        model,
        output: Output.object({ schema: getSchema(params) }),
        prompt: userPrompt,
        providerOptions,
        reasoning,
      }),
    libraryInput: true,
    systemPrompt,
    task: "coverage-check",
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
