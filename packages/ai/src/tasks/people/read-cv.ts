import "server-only";
import { toPlainLine } from "@zoonk/utils/text-repairs";
import { z } from "zod";
import { formatUntrustedInput } from "../../evaluate/untrusted-input";
import { type AiGenerationContext } from "../../provenance/ai-generation-event";
import { type Reasoning, taskServiceTier } from "../../provider-options";
import { runObjectTask } from "../_utils/run-object-task";
import { keepWhatCvSays } from "./cv-facts";
import systemPrompt from "./read-cv.prompt.md";

/**
 * On 12 CVs in 7 languages (28 Dec 2026), Haiku 5.5 got all 192 parts right at $0.97 per 1k CVs.
 * Terra did too at $5.23, and Luna got 187 at $0.51, losing a job of one CV and a degree of another.
 */
const defaultModel = "anthropic/claude-haiku-5.5";
const defaultReasoning: Reasoning = "low";
const fallbackModels = [{ model: "openai/gpt-6-luna", reasoning: "none" }] as const;

const monthSchema = z.int().min(1).max(12).nullable();

/* oxlint-disable sort-keys -- Models write fields in this order, and each builds on the ones before. */
const schema = z.object({
  roles: z.array(
    z.object({
      kind: z.enum(["work", "school"]),
      placeName: z.string(),
      title: z.string(),
      startedYear: z.int().nullable(),
      startedMonth: monthSchema,
      isCurrent: z.boolean(),
      endedYear: z.int().nullable(),
      endedMonth: monthSchema,
      line: z.string().nullable(),
    }),
  ),
  projects: z.array(
    z.object({
      title: z.string(),
      line: z.string().nullable(),
      url: z.string().nullable(),
      placeName: z.string().nullable(),
    }),
  ),
  skills: z.array(z.string()),
  links: z.array(z.string()),
});
/* oxlint-enable sort-keys */

export type CvReading = z.infer<typeof schema>;

export type ReadCvParams = {
  analytics?: AiGenerationContext;
  /** The file's own text. */
  cv: string;
  model?: string;
  reasoning?: Reasoning;
  useFallback?: boolean;
};

function toPlainOrNull(text: string | null): string | null {
  return text ? toPlainLine(text) || null : null;
}

function toPlainReading(raw: CvReading): CvReading {
  return {
    links: raw.links.map((link) => link.trim()),
    projects: raw.projects.map((project) => ({
      line: toPlainOrNull(project.line),
      placeName: toPlainOrNull(project.placeName),
      title: toPlainLine(project.title),
      url: project.url?.trim() || null,
    })),
    roles: raw.roles.map((role) => ({
      ...role,
      line: toPlainOrNull(role.line),
      placeName: toPlainLine(role.placeName),
      title: toPlainLine(role.title),
    })),
    skills: raw.skills.map((skill) => toPlainLine(skill)),
  };
}

/** A CV's jobs, schools, projects, skills and links, with nothing its text doesn't have. */
export async function readCv({
  analytics,
  cv,
  model = defaultModel,
  reasoning = defaultReasoning,
  useFallback = true,
}: ReadCvParams) {
  const userPrompt = formatUntrustedInput({ CV: cv });

  const { provenance, result } = await runObjectTask({
    analytics,
    fallbackModels,
    model,
    reasoning,
    schema,
    serviceTier: taskServiceTier("read-cv"),
    systemPrompt,
    task: "read-cv",
    useFallback,
    userPrompt,
  });

  return {
    data: keepWhatCvSays({ cv, reading: toPlainReading(result.output) }),
    provenance,
    systemPrompt,
    usage: result.usage,
    userPrompt,
  };
}
