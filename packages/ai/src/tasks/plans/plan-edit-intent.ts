import "server-only";
import { LANGUAGE_FOCUSES, type LanguageFocus } from "@zoonk/utils/language-focus";
import { type LanguageModelUsage, Output, generateText } from "ai";
import { z } from "zod";
import { formatUntrustedInput } from "../../evaluate/untrusted-input";
import { type AiGenerationContext } from "../../provenance/ai-generation-event";
import { runTaskGeneration } from "../../provenance/run-task-generation";
import { type Reasoning, buildProviderOptions } from "../../provider-options";
import { getPromptLanguageName } from "../_utils/prompt-language";
import {
  AREA_STARTS,
  LANGUAGE_ACTIVITIES,
  type PlanEdit,
  WRITTEN_CADENCES,
  normalizePlanEdit,
} from "./normalize-plan-edit";
import {
  DEEPENING_SCOPES,
  type DeepeningLesson,
  type OpenDeepeningProposal,
} from "./plan-edit-deepening";
import { type PlanEditSkill, toSkillKey } from "./plan-edit-focus";
import systemPrompt from "./plan-edit-intent.prompt.md";
import { formatMemory, formatToday, formatWeek } from "./plan-prompt-format";

/**
 * An edit must match the request, not just its kind: on 58 cases (8 Nov 2026), Flash Lite passed
 * every check on 55 at $1.02/1k, Haiku 5.5 on 52 and Luna on 51 (both without reasoning, at
 * $0.22/1k and $0.12/1k), dropping focused parts and merging weekday and Saturday minutes.
 */
const defaultModel = "google/gemini-3.5-flash-lite";
const fallbackModels = ["anthropic/claude-haiku-5.5", "openai/gpt-6-luna"] as const;

export { type PlanEditTopic } from "./plan-edit-topics";

export const PLAN_EDIT_KINDS = [
  "setDailyMinutes",
  "setWeekdayMinutes",
  "addLightWeek",
  "setTargetDate",
  "clearTargetDate",
  "focusAreas",
  "reduceAreas",
  "skipAreas",
  "restoreAreas",
  "skipActivities",
  "restoreActivities",
  "setPracticeBias",
  "setDifficultyBias",
  "setLanguageFocus",
  "setAreaStart",
  "setWrittenCadence",
  "addExamStrategy",
  "addTopics",
  "deepenTopic",
  "reviseDeepening",
] as const;

/** Flat, with nullable fields, so every provider's structured output reads it the same way. */
const changeSchema = z.object({
  activities: z.array(z.enum(LANGUAGE_ACTIVITIES)).nullable(),
  areas: z.array(z.string()).nullable(),
  bias: z
    .enum(["moreExplanation", "balanced", "morePractice", "easier", "standard", "harder"])
    .nullable(),
  cadence: z.enum(WRITTEN_CADENCES).nullable(),
  date: z.string().nullable(),
  focus: z.enum(LANGUAGE_FOCUSES).nullable(),
  kind: z.enum(PLAN_EDIT_KINDS),
  lessons: z.int().nullable(),
  minutes: z.number().nullable(),
  parts: z
    .array(z.object({ area: z.string(), name: z.string(), skills: z.array(z.string()) }))
    .nullable(),
  scope: z.enum(DEEPENING_SCOPES).nullable(),
  start: z.enum(AREA_STARTS).nullable(),
  topics: z
    .array(z.object({ area: z.string().nullable(), description: z.string(), name: z.string() }))
    .nullable(),
  weekdays: z.array(z.number()).nullable(),
});

const schema = z.object({
  changes: z.array(changeSchema),
  leftOut: z.array(z.string()),
  summary: z.string(),
  understood: z.boolean(),
});

export type PlanEditInput = {
  /** The only names "focus" and "skip" may use. */
  areas: string[];
  dailyMinutes: number;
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
  /** Sunday first. */
  weekdayMinutes: number[];
  writtenParts?: readonly string[];
};

export type PlanEditParams = PlanEditInput & {
  dailyMinutesLimits: { min: number; max: number };
  analytics?: AiGenerationContext;
  model?: string;
  reasoning?: Reasoning;
  useFallback?: boolean;
};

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

function buildUserPrompt(input: PlanEditInput): string {
  const areas = formatAreas(input);

  return `
    LANGUAGE: ${getPromptLanguageName({ language: input.language })}
    TODAY: ${formatToday(input.today)}
    GOAL_KIND: ${input.goalKind}
    LANGUAGE_FOCUS: ${input.languageFocus ?? "none"}
    EXAM_STRATEGY_OFFERED: ${input.examStrategyOffered === true}
    DAILY_MINUTES: ${input.dailyMinutes}
    WEEK: ${formatWeek(input.weekdayMinutes)}
    TARGET_DATE: ${input.targetDate ?? "none"}
    AREAS: ${areas}${formatSubjectsNote(input)}
    WRITTEN_PARTS: ${input.writtenParts?.length ? input.writtenParts.join(", ") : "none"}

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
  const { analytics, model = defaultModel, reasoning, useFallback = true } = params;
  const userPrompt = buildUserPrompt(params);
  const providerOptions = buildProviderOptions({ fallbackModels, model, useFallback });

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

/** Evaluation models can pick a kind but not fill minutes, weekdays, dates or areas. */
export const planEditKindClassifier = {
  instructions: systemPrompt,
  labels: {
    addExamStrategy: "Add the optional exam strategy lessons currently offered by the plan.",
    addLightWeek: "A lighter week at half the time: a trip, a busy or tiring week.",
    addTopics:
      "Add topics or a project the plan doesn't teach yet, or more lessons on a topic it teaches, such as more of the learner's field or a portfolio project.",
    clearTargetDate: "Remove the goal's date or deadline.",
    deepenTopic: "Add more lessons about the lesson or step the learner is studying.",
    focusAreas: "More time and depth for some areas of the plan, which come first.",
    none: "Not a change to the plan, unclear, or a different goal.",
    reduceAreas: "Less time for some areas the learner wants less of, which stay in the plan.",
    restoreActivities: "Bring back a kind of language practice that was left out.",
    restoreAreas:
      "Bring back areas that were skipped, or give areas with less time their usual time.",
    reviseDeepening: "Revise the prior deepening, such as choosing the areas that make room.",
    setAreaStart:
      "Some areas' lessons are too basic: start them past the basics, or from them again.",
    setDailyMinutes: "A new daily time for every study day.",
    setDifficultyBias: "Lessons feel too easy or too hard.",
    setLanguageFocus:
      "A language plan that leans toward speaking and holding conversations with people, or back to every skill alike.",
    setPracticeBias: "More practice or more explanation.",
    setTargetDate: "A new date for the exam or goal.",
    setWeekdayMinutes: "A different time or a day off on some weekdays only.",
    setWrittenCadence:
      "How often to practice the exam's written tests (an essay): every week, every other week or only near the exam.",
    skipActivities: "Leave a kind of language practice (words, listening, writing, speaking) out.",
    skipAreas: "Leave some areas out of the plan.",
  } satisfies Record<(typeof PLAN_EDIT_KINDS)[number] | "none", string>,
  toInput: toClassifierInput,
};
