import "server-only";
import { toIsoDay } from "@zoonk/utils/calendar-day";
import { DAYS_PER_WEEK, MS_PER_DAY } from "@zoonk/utils/date";
import { GOAL_PURPOSES } from "@zoonk/utils/goal-purpose";
import { LANGUAGE_FOCUSES } from "@zoonk/utils/language-focus";
import { Output, generateText } from "ai";
import { z } from "zod";
import { formatUntrustedInput } from "../../evaluate/untrusted-input";
import { type AiGenerationContext } from "../../provenance/ai-generation-event";
import { runTaskGeneration } from "../../provenance/run-task-generation";
import { type Reasoning, type ServiceTier, buildProviderOptions } from "../../provider-options";
import { fillPromptLanguages, getPromptLanguageName } from "../_utils/prompt-language";
import { selectPromptVariants } from "../_utils/prompt-variants";
import { normalizeGoalUnderstanding } from "./normalize-goal-understanding";
import template from "./understand-goal.prompt.md";
import { type RawGoalUnderstanding } from "./understood-goal";

export type { GoalUnderstanding, UnderstoodGoal } from "./understood-goal";

/**
 * The first wait a new learner sees, within 3 s at p50 and 5 s at p95. Ten runs of 190 goals at
 * the priority tier this call runs at (11 Dec 2026): Luna at minimal reasoning failed a check on 70
 * of 1,900 in 2.46 s p50 at $0.40/1k; Flash Lite on 175 in 1.45 s at $2.92/1k, dropping a named
 * specialty and moving on unrelated goals with each prompt edit. At minimal, as the chain sends
 * them, Flash Lite failed 59 of 570 (three runs) and Haiku 5.5 68.
 */
const defaultModel = "openai/gpt-6-luna";
const defaultReasoning: Reasoning = "minimal";
const fallbackModels = ["google/gemini-3.5-flash-lite", "anthropic/claude-haiku-5.5"] as const;

/**
 * Flat, so every provider's structured output reads it the same way. Text and lists the words don't
 * give are empty, so only choices and numbers are nullable: Claude Sonnet refuses a schema with more
 * than 16 nullable fields.
 */
const goalSchema = z.object({
  breadth: z.enum(["field", "bounded"]).nullable(),
  contentCountry: z.string(),
  countryDependent: z.boolean(),
  displayName: z.string(),
  examCountries: z.array(z.string()),
  examDay: z.enum(["official", "booked"]).nullable(),
  examMonth: z.number().nullable(),
  examName: z.string(),
  examNotBooked: z.boolean(),
  examOption: z.string(),
  examSubjects: z.array(z.string()),
  examTarget: z.enum(["admission", "score", "position"]).nullable(),
  examYear: z.number().nullable(),
  institution: z.string(),
  kind: z.enum(["learn", "exam", "language"]),
  languageFocus: z.enum(LANGUAGE_FOCUSES).nullable(),
  level: z.string(),
  nativeLanguage: z.string(),
  ownLevel: z.enum(["none", "basic", "intermediate", "advanced"]).nullable(),
  purpose: z.enum(GOAL_PURPOSES).nullable(),
  reason: z.string(),
  role: z.string(),
  subject: z.string(),
  subjectIsDiscipline: z.boolean(),
  targetCourse: z.string(),
  targetDate: z.string(),
  targetLanguage: z.string(),
  targetPosition: z.string(),
  targetScore: z.string(),
  title: z.string(),
});

// oxlint-disable-next-line eslint/sort-keys -- The model decides whether to ask before writing any goals.
const materialSchema = z.object({
  route: z
    .enum(["goals", "explain", "instrument", "unsafe", "unclear"])
    .describe(
      "A subject alone, a clear goal alongside unnamed finals, a licence, or a public-service exam or vacancy (concurso) is goals, even without a country or specialty. A job at a specific private company is unclear unless they say which occasion. Studying for a role never implies an interview.",
    ),
  question: z.string(),
  choices: z.array(z.string()),
  instrument: z.string(),
  goals: z.array(goalSchema),
}) satisfies z.ZodType<RawGoalUnderstanding>;

/**
 * Material's own rules already say when an exam on it is a class test; asking again there made
 * readings take a test's date from a syllabus.
 */
const wordsSchema = materialSchema.extend({
  goals: z.array(goalSchema.extend({ classTest: z.boolean() })),
}) satisfies z.ZodType<RawGoalUnderstanding>;

type GoalMaterial = {
  /** What the learner chose to do with it; null when they didn't say. */
  intent: "exam" | "understand" | null;
  /**
   * The learner's files, links or pasted text: whole when short, one line per page when long. Null
   * when nothing in them could be read, so the model still learns the intent.
   */
  overview: string | null;
};

export type UnderstandGoalInput = {
  clarifications?: string;
  goal: string;
  language: string;
  material?: GoalMaterial | null;
  /** For relative dates. */
  today: string;
};

export type UnderstandGoalParams = UnderstandGoalInput & {
  analytics?: AiGenerationContext;
  model?: string;
  reasoning?: Reasoning;
  serviceTier?: ServiceTier;
  useFallback?: boolean;
};

/** Material with nothing readable says only what the learner chose; without a choice it says nothing. */
function getMaterialPrompt(material: GoalMaterial | null | undefined) {
  if (material?.overview) {
    return { intent: material.intent, overview: material.overview };
  }

  if (material?.intent) {
    return { intent: material.intent, overview: null };
  }

  return null;
}

function getSystemPrompt({
  language,
  material,
}: {
  language: string;
  material: GoalMaterial | null;
}): string {
  const variants = {
    material: Boolean(material?.overview),
    unreadMaterial: material?.overview === null,
    wordsOnly: !material?.overview,
  };

  return fillPromptLanguages({
    learnerLanguage: language,
    template: selectPromptVariants({ template, variants }),
  });
}

function toUntrustedFields(input: UnderstandGoalInput): Record<string, string> {
  const overview = getMaterialPrompt(input.material)?.overview;

  return {
    GOAL: input.goal,
    ...(input.clarifications && { CLARIFICATIONS: input.clarifications }),
    ...(overview && { MATERIAL: overview }),
  };
}

const WEEKDAY = new Intl.DateTimeFormat("en-US", { timeZone: "UTC", weekday: "long" });

/** A short test's date is usually a weekday ("on Friday"), which models count wrong from a date alone. */
function listComingDays(today: string): string {
  const start = Date.parse(`${today}T00:00:00Z`);

  return Array.from({ length: DAYS_PER_WEEK }, (_, index) => {
    const day = new Date(start + (index + 1) * MS_PER_DAY);
    return `${WEEKDAY.format(day)} ${toIsoDay(day)}`;
  }).join(", ");
}

function buildMaterialLines(input: UnderstandGoalInput): string {
  const material = getMaterialPrompt(input.material);

  if (!material) {
    return "";
  }

  const intent = material.intent ? `\n    MATERIAL_INTENT: ${material.intent}` : "";
  return `\n    COMING_DAYS: ${listComingDays(input.today)}${intent}`;
}

function buildUserPrompt(input: UnderstandGoalInput): string {
  return `
    LANGUAGE: ${getPromptLanguageName({ language: input.language })}
    TODAY: ${input.today}${buildMaterialLines(input)}

${formatUntrustedInput(toUntrustedFields(input))}
  `;
}

/** Targets are the learner's own; nothing here is a promise. */
export async function understandGoal(params: UnderstandGoalParams) {
  const {
    analytics,
    model = defaultModel,
    reasoning = defaultReasoning,
    serviceTier,
    useFallback = true,
  } = params;

  const userPrompt = buildUserPrompt(params);

  const systemPrompt = getSystemPrompt({
    language: params.language,
    material: getMaterialPrompt(params.material),
  });

  const providerOptions = buildProviderOptions({ fallbackModels, model, serviceTier, useFallback });

  const { provenance, result } = await runTaskGeneration({
    analytics,
    generate: () =>
      generateText({
        instructions: systemPrompt,
        model,
        output: Output.object<RawGoalUnderstanding>({
          schema: params.material?.overview ? materialSchema : wordsSchema,
        }),
        prompt: userPrompt,
        providerOptions,
        reasoning,
      }),
    systemPrompt,
    task: "understand-goal",
  });

  const data = normalizeGoalUnderstanding({
    materialIntent: params.material?.intent ?? null,
    raw: result.output,
    today: params.today,
  });

  return { data, provenance, systemPrompt, usage: result.usage, userPrompt };
}

/** Only the route: evaluation models can pick one but can't fill goals, dates or titles. */
export const goalRouteClassifier = {
  instructions: getSystemPrompt({ language: "en", material: null }),
  labels: {
    explain: "A one-off question about how or why something works or what something means.",
    goals: "Something to study for: an exam, a language, a subject, a skill or a project.",
    instrument: "Learning to play a musical instrument or to sing.",
    unclear: "The subject is missing or different readings would materially change the plan.",
    unsafe: "A harmful goal, gambling or cheating.",
  } satisfies Record<RawGoalUnderstanding["route"], string>,
  toInput: toUntrustedFields,
};
