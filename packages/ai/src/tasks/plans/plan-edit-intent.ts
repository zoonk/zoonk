import "server-only";
import { type LanguageFocus } from "@zoonk/utils/language-focus";
import { type LanguageModelUsage, Output, generateText } from "ai";
import { z } from "zod";
import { formatUntrustedInput } from "../../evaluate/untrusted-input";
import { type AiGenerationContext } from "../../provenance/ai-generation-event";
import { runTaskGeneration } from "../../provenance/run-task-generation";
import { type Reasoning, buildProviderOptions, taskServiceTier } from "../../provider-options";
import { getPromptLanguageName } from "../_utils/prompt-language";
import { selectPromptVariants } from "../_utils/prompt-variants";
import { AREA_STARTS, type PlanEdit, normalizePlanEdit } from "./normalize-plan-edit";
import {
  DEEPENING_SCOPES,
  type DeepeningLesson,
  type OpenDeepeningProposal,
} from "./plan-edit-deepening";
import { type PlanEditSkill, toSkillKey } from "./plan-edit-focus";
import promptTemplate from "./plan-edit-intent.prompt.md";
import { formatMemory, formatToday } from "./plan-prompt-format";

/**
 * An edit must match the request, not just its kind: on 58 cases (8 Nov 2026), Flash Lite passed
 * every check on 55 at $1.02/1k, Haiku 5.5 on 52 and Luna on 51 (both without reasoning, at
 * $0.22/1k and $0.12/1k), dropping focused parts and merging weekday and Saturday minutes.
 */
const defaultModel = "google/gemini-3.5-flash-lite";
const fallbackModels = ["anthropic/claude-haiku-5.5", "openai/gpt-6-luna"] as const;

const PLAN_EDIT_KINDS = ["focusAreas", "addTopics", "deepenTopic", "reviseDeepening"] as const;

/** The changes whose words must find their skills or topics; core applies the others as asked. */
export type PlanEditKind = (typeof PLAN_EDIT_KINDS)[number];

/** Flat, with nullable fields, so every provider's structured output reads it the same way. */
const changeSchema = z.object({
  areas: z.array(z.string()).nullable(),
  bias: z.enum(["easier", "standard", "harder"]).nullable(),
  kind: z.enum(PLAN_EDIT_KINDS),
  lessons: z.int().nullable(),
  parts: z
    .array(z.object({ area: z.string(), name: z.string(), skills: z.array(z.string()) }))
    .nullable(),
  scope: z.enum(DEEPENING_SCOPES).nullable(),
  start: z.enum(AREA_STARTS).nullable(),
  topics: z
    .array(z.object({ area: z.string().nullable(), description: z.string(), name: z.string() }))
    .nullable(),
});

const schema = z.object({
  changes: z.array(changeSchema),
  leftOut: z.array(z.string()),
  summary: z.string(),
  understood: z.boolean(),
});

type ContextField = "lessons" | "scope";
type FullChange = z.infer<typeof changeSchema>;

type RawPlanEdit = Omit<z.infer<typeof schema>, "changes"> & {
  changes: (Omit<FullChange, ContextField> & Partial<Pick<FullChange, ContextField>>)[];
};

export type PlanEditInput = {
  /** The only names "focus" and "skip" may use. */
  areas: string[];
  examStrategyOffered?: boolean;
  lesson?: DeepeningLesson;
  openProposal?: OpenDeepeningProposal;
  goalKind: "exam" | "explain" | "language" | "learn";
  language: string;
  languageFocus?: LanguageFocus;
  /** It fills in what the request leaves open and never adds a change on its own. */
  memory?: readonly string[];
  request: string;
  /** So a focus can name part of an area; without them, focuses take whole areas. */
  skills?: readonly PlanEditSkill[];
  targetDate: string | null;
  today: string;
  writtenParts?: readonly string[];
};

export type PlanEditParams = PlanEditInput & {
  analytics?: AiGenerationContext;
  /** The answer can't be another kind, so a request is never read as a change nobody asked for. */
  kind: PlanEditKind;
  lessons?: number | null;
  model?: string;
  reasoning?: Reasoning;
  useFallback?: boolean;
};

function getPlanEditVariants(input: PlanEditInput) {
  return {
    exam: input.goalKind === "exam",
    examStrategy: input.examStrategyOffered === true,
    language: input.goalKind === "language",
    languageFocus: Boolean(input.languageFocus),
    lesson: Boolean(input.lesson),
    proposal: Boolean(input.openProposal),
    written: Boolean(input.writtenParts?.length),
  };
}

type PlanEditVariants = ReturnType<typeof getPlanEditVariants>;

const KIND_VARIANTS: Partial<Record<PlanEditKind, keyof PlanEditVariants>> = {
  deepenTopic: "lesson",
  reviseDeepening: "proposal",
};

const FIELD_KINDS: [ContextField, PlanEditKind[]][] = [
  ["lessons", ["deepenTopic", "reviseDeepening"]],
  ["scope", ["deepenTopic"]],
];

/** A field only for a call whose kind uses it. */
function getPlanEditSchema({
  kind,
  variants,
}: {
  kind: PlanEditKind;
  variants: PlanEditVariants;
}): z.ZodType<RawPlanEdit> {
  const variant = KIND_VARIANTS[kind];
  const kinds = variant === undefined || variants[variant] ? [kind] : [];

  const omitted: Partial<Record<ContextField, true>> = {};

  for (const [field, fieldKinds] of FIELD_KINDS) {
    if (!kinds.some((offered) => fieldKinds.includes(offered))) {
      omitted[field] = true;
    }
  }

  const change = changeSchema.omit(omitted).extend({ kind: z.enum(kinds) });
  return schema.extend({ changes: z.array(change) });
}

function getPlanEditPrompt(variants: PlanEditVariants): string {
  return selectPromptVariants({ template: promptTemplate, variants });
}

/** `step`, not `stepTopic`: a key with "topic" in it reads as the answer to "more on this topic". */
function formatLesson({ area, finished, skill, stepTopic, title }: DeepeningLesson) {
  return JSON.stringify({ area, finished, skill, step: stepTopic, title });
}

function formatAreas(input: PlanEditInput): string {
  if (input.areas.length === 0) {
    return "none";
  }

  const skills = (input.skills ?? []).map((skill, index) => ({ ...skill, key: toSkillKey(index) }));

  return input.areas
    .map((area) =>
      [
        `\n- ${area}`,
        ...skills
          .filter((skill) => skill.area === area)
          .map(
            (skill) =>
              `\n  ${skill.key} ${skill.subject ? `[${skill.subject}] ` : ""}${skill.name}`,
          ),
      ].join(""),
    )
    .join("");
}

/**
 * Only plans whose notice splits areas into subjects get the rule, since any wording about subjects
 * made the production model take a single-subject class test's topics for its whole area.
 */
function formatSubjectsNote(input: PlanEditInput): string {
  return input.skills?.some((skill) => skill.subject)
    ? `\n    SUBJECTS: a [subject] before a skill is the part of its area that skill belongs to. A subject the learner names, even alone ("more history"), is a part with its skills, never the whole area.`
    : "";
}

function formatContextLines(input: PlanEditInput): string {
  return [
    input.languageFocus && `LANGUAGE_FOCUS: ${input.languageFocus}`,
    input.goalKind === "exam" && `TARGET_DATE: ${input.targetDate ?? "none"}`,
  ]
    .filter(Boolean)
    .map((line) => `\n    ${line}`)
    .join("");
}

function buildUserPrompt(input: PlanEditInput): string {
  const areas = formatAreas(input);

  return `
    LANGUAGE: ${getPromptLanguageName({ language: input.language })}
    TODAY: ${formatToday(input.today)}
    GOAL_KIND: ${input.goalKind}${formatContextLines(input)}
    AREAS: ${areas}${formatSubjectsNote(input)}${input.writtenParts?.length ? `\n    WRITTEN_PARTS: ${input.writtenParts.join(", ")}` : ""}

${formatUntrustedInput({
  ...(input.lesson && { LESSON: formatLesson(input.lesson) }),
  MEMORY: formatMemory(input.memory),
  ...(input.openProposal && { OPEN_PROPOSAL: JSON.stringify(input.openProposal) }),
  REQUEST: input.request,
})}
  `;
}

/**
 * A request that isn't a plan change comes back as not understood. Parts no change covers ("and
 * aim for 800") come back as `leftOut`, so whoever asked can answer them instead of dropping them.
 */
export async function interpretPlanEdit(
  params: PlanEditParams,
): Promise<{
  data: PlanEdit;
  provenance: Awaited<ReturnType<typeof runTaskGeneration>>["provenance"];
  systemPrompt: string;
  usage: LanguageModelUsage;
  userPrompt: string;
}> {
  const { analytics, kind, model = defaultModel, reasoning, useFallback = true } = params;
  const variants = getPlanEditVariants(params);
  const systemPrompt = getPlanEditPrompt(variants);
  const userPrompt = buildUserPrompt(params);

  const providerOptions = buildProviderOptions({
    fallbackModels,
    model,
    serviceTier: taskServiceTier("plan-edit-intent"),
    useFallback,
  });

  const { provenance, result } = await runTaskGeneration({
    analytics,
    generate: () =>
      generateText({
        instructions: systemPrompt,
        model,
        output: Output.object<RawPlanEdit>({ schema: getPlanEditSchema({ kind, variants }) }),
        prompt: userPrompt,
        providerOptions,
        reasoning,
      }),
    systemPrompt,
    task: "plan-edit-intent",
  });

  const data = normalizePlanEdit({ input: params, raw: result.output });

  return { data, provenance, systemPrompt, usage: result.usage, userPrompt };
}

function toClassifierInput(input: PlanEditInput): Record<string, string> {
  return {
    AREAS: input.areas.join("\n") || "none",
    EXAM_STRATEGY_OFFERED: String(input.examStrategyOffered === true),
    LANGUAGE_FOCUS: input.languageFocus ?? "none",
    ...(input.lesson && { LESSON: formatLesson(input.lesson) }),
    ...(input.openProposal && { OPEN_PROPOSAL: JSON.stringify(input.openProposal) }),
    REQUEST: input.request,
    TARGET_DATE: input.targetDate ?? "none",
    TODAY: formatToday(input.today),
  };
}

/** Evaluation models can pick a kind but not fill its areas or topics. */
export const planEditKindClassifier = {
  instructions: getPlanEditPrompt({
    exam: true,
    examStrategy: true,
    language: true,
    languageFocus: true,
    lesson: true,
    proposal: true,
    written: true,
  }),
  labels: {
    addTopics:
      "Add topics or a project the plan doesn't teach yet, or more lessons on a topic it teaches, such as more of the learner's field or a portfolio project.",
    deepenTopic: "Add more lessons about the lesson or step the learner is studying.",
    focusAreas: "More time and depth for some areas of the plan, which come first.",
    none: "Not a change to the plan, unclear, or a different goal.",
    reviseDeepening: "Revise the prior deepening, such as choosing the areas that make room.",
  } satisfies Record<PlanEditKind | "none", string>,
  toInput: toClassifierInput,
};
