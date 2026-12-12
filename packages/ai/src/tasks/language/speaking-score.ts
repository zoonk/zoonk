import "server-only";
import { type CefrLevel } from "@zoonk/utils/cefr";
import { mapJsonStrings } from "@zoonk/utils/json";
import { replaceEmDashes } from "@zoonk/utils/string";
import { Output, generateText } from "ai";
import { z } from "zod";
import { formatUntrustedInput } from "../../evaluate/untrusted-input";
import { type AiGenerationContext } from "../../provenance/ai-generation-event";
import { runTaskGeneration } from "../../provenance/run-task-generation";
import { type Reasoning, buildProviderOptions, taskServiceTier } from "../../provider-options";
import { NEUTRAL_ADDRESS_PROMPT } from "../_utils/address-form";
import { fillPromptLanguages, getPromptLanguageName } from "../_utils/prompt-language";
import { selectPromptVariants } from "../_utils/prompt-variants";
import regionalFormsPrompt from "../_utils/regional-forms.prompt.md";
import {
  type ConversationTurn,
  formatConversationTranscript,
} from "./_utils/conversation-transcript";
import {
  SPEAKING_EXAM_VARIETIES,
  type SpeakingExam,
  type SpeakingMockExam,
} from "./exam-speaking-exams";
import {
  type SpeakingCriterion,
  type SpeakingGrade,
  listRatedCriteria,
  toSpeakingGrade,
} from "./speaking-bands";
import cambridgeRubric from "./speaking-score-cambridge.prompt.md";
import deleRubric from "./speaking-score-dele.prompt.md";
import delfRubric from "./speaking-score-delf.prompt.md";
import goetheRubric from "./speaking-score-goethe.prompt.md";
import ieltsRubric from "./speaking-score-ielts.prompt.md";
import toeflRubric from "./speaking-score-toefl.prompt.md";
import basePrompt from "./speaking-score.prompt.md";

/**
 * Graded with one rubric after the IELTS, TOEFL and certificate graders merged, Luna scored 7.8 to
 * 9.2 per exam (27 Oct 2026); Flash Lite still overrated and misquoted. On 8 cases (11 Nov 2026),
 * Muse Ember matched Luna (8.67 to 8.63) at $4.49/1k against $0.96/1k, and won a blind read 3 to 1
 * against Gemini 3.8 Flash (7.99, $8.15/1k), which dropped Portuguese accents.
 * Muse Ember 1.1 replaced 1.0 on 9 Dec 2026: 8.29 for both on 18 cases at 38 s against 55 s p50
 * for $4.02 against $4.86/1k at list price. Haiku 5.5 scored 7.51 at $2.14/1k on 18 cases × 2 runs
 * (9 Dec 2026), against Luna's 8.78 at $0.97.
 */
const defaultModel = "openai/gpt-6-luna";
const fallbackModels = ["meta/muse-ember-1.1", "google/gemini-3.8-flash"] as const;

function withRubric({ english, rubric }: { english: boolean; rubric: string }): string {
  const prompt = selectPromptVariants({ template: basePrompt, variants: { english } });
  return `${prompt}\n${rubric}\n${regionalFormsPrompt}\n${NEUTRAL_ADDRESS_PROMPT}`;
}

const SYSTEM_PROMPTS: Record<SpeakingExam | SpeakingMockExam, string> = {
  cambridge: withRubric({ english: true, rubric: cambridgeRubric }),
  dele: withRubric({ english: false, rubric: deleRubric }),
  delf: withRubric({ english: false, rubric: delfRubric }),
  goethe: withRubric({ english: false, rubric: goetheRubric }),
  ielts: withRubric({ english: true, rubric: ieltsRubric }),
  toefl: withRubric({ english: true, rubric: toeflRubric }),
};

/* oxlint-disable eslint/sort-keys -- Structured output follows schema property order: the evidence comes before the band it supports, the tip last. */
const criterionSchema = z.object({
  evidence: z.string(),
  bandLow: z.number(),
  bandHigh: z.number(),
  tip: z.string(),
});
/* oxlint-enable eslint/sort-keys */

export type ScoreSpeakingParams = {
  exam: SpeakingExam | SpeakingMockExam;
  title: string;
  /** IELTS and TOEFL rate every level on one scale. */
  level?: CefrLevel;
  task: {
    brief: string;
    minutes: { max: number; min: number };
    name: string;
    role: "examiner" | "partner";
  };
  /** In the order the result lists them. Typed replies aren't rated on the voice-only ones. */
  criteria: readonly SpeakingCriterion[];
  /** The voice model is the "character" and the candidate the "learner". Candidate turns are untrusted. */
  turns: ConversationTurn[];
  spokenSeconds: number;
  learnerLanguage: string;
  model?: string;
  useFallback?: boolean;
  reasoning?: Reasoning;
  analytics?: AiGenerationContext;
};

/** One key per criterion, so the model can't skip or repeat one. */
function buildSchema(criteria: readonly SpeakingCriterion[]) {
  const keys = criteria.map((criterion) => criterion.key);
  const [first = "", ...rest] = keys;

  return z.object({
    ...Object.fromEntries(keys.map((key) => [key, criterionSchema])),
    focus: z.enum([first, ...rest]),
  });
}

function describeBands(criterion: SpeakingCriterion): string {
  const half = criterion.halfBands ? ", half bands allowed" : "";

  const level =
    criterion.levelBand === null ? "" : `, band ${criterion.levelBand} describes the exam's level`;

  const scope = criterion.scope === "test" ? "; rated once for the whole paper" : "";
  return `bands ${criterion.minBand ?? 0} to ${criterion.maxBand}${half}${level}${scope}`;
}

function formatCriteria(criteria: readonly SpeakingCriterion[]): string {
  return criteria
    .map(
      (criterion) => `    - \`${criterion.key}\` "${criterion.name}": ${describeBands(criterion)}`,
    )
    .join("\n");
}

/** A call where the candidate spoke for no time but has replies was typed, with no microphone. */
function formatSpokenTime(spokenSeconds: number): string {
  const seconds = Math.round(spokenSeconds);
  return seconds > 0 ? `CANDIDATE_SPOKEN_SECONDS: ${seconds}` : "CANDIDATE_TYPED: true";
}

function buildUserPrompt(
  params: ScoreSpeakingParams & { rated: readonly SpeakingCriterion[] },
): string {
  const transcript = formatConversationTranscript({
    labels: {
      character: params.task.role === "partner" ? "PARTNER" : "EXAMINER",
      learner: "CANDIDATE",
    },
    turns: params.turns,
  });

  const lines = [
    `EXAM: ${params.title}`,
    `TASK: ${params.task.name}`,
    `TASK_BRIEF: ${params.task.brief}`,
    params.level && `LEVEL: ${params.level}`,
    `CRITERIA:\n${formatCriteria(params.rated)}`,
    `TARGET_LANGUAGE: ${SPEAKING_EXAM_VARIETIES[params.exam]}`,
    `LEARNER_LANGUAGE: ${getPromptLanguageName({ language: params.learnerLanguage })}`,
    formatSpokenTime(params.spokenSeconds),
  ].filter(Boolean);

  return `${lines.join("\n")}\n\n${formatUntrustedInput({ TRANSCRIPT: transcript })}`;
}

/** The exam names its own variety, such as British English for Cambridge. */
function buildSystemPrompt({ exam, learnerLanguage }: ScoreSpeakingParams): string {
  return fillPromptLanguages({ learnerLanguage, template: SYSTEM_PROMPTS[exam] }).replaceAll(
    "{{TARGET_LANGUAGE}}",
    () => SPEAKING_EXAM_VARIETIES[exam],
  );
}

/**
 * Pronunciation is rated for intelligibility only, as a wider range: a transcript can't show sound.
 * It's an estimate, never an official score.
 */
export async function scoreSpeaking(params: ScoreSpeakingParams) {
  const { analytics, model = defaultModel, reasoning, useFallback = true } = params;
  const systemPrompt = buildSystemPrompt(params);
  const { spokenSeconds } = params;
  const rated = listRatedCriteria({ criteria: params.criteria, spokenSeconds });
  const userPrompt = buildUserPrompt({ ...params, rated });
  const schema = buildSchema(rated);

  const providerOptions = buildProviderOptions({
    fallbackModels,
    model,
    serviceTier: taskServiceTier("speaking-score"),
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
    systemPrompt,
    task: "speaking-score",
  });

  const output = schema.parse(mapJsonStrings(result.output, replaceEmDashes));
  const minMinutes = params.task.minutes.min;

  const data: SpeakingGrade = toSpeakingGrade({
    criteria: rated,
    minMinutes,
    output,
    spokenSeconds,
    turns: params.turns,
  });

  return { data, provenance, systemPrompt, usage: result.usage, userPrompt };
}
