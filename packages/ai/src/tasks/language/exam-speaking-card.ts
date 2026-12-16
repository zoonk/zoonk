import "server-only";
import { type CefrLevel } from "@zoonk/utils/cefr";
import { mapJsonStrings } from "@zoonk/utils/json";
import { hashSeed } from "@zoonk/utils/seeded-random";
import { replaceEmDashes } from "@zoonk/utils/string";
import { Output, generateText } from "ai";
import { z } from "zod";
import { type AiGenerationContext } from "../../provenance/ai-generation-event";
import { runTaskGeneration } from "../../provenance/run-task-generation";
import { type Reasoning, buildProviderOptions, taskServiceTier } from "../../provider-options";
import { formatCast } from "../_utils/cast";
import { fillPromptLanguages, getPromptLanguageName } from "../_utils/prompt-language";
import { selectPromptVariants } from "../_utils/prompt-variants";
import { type CallHints, callHints, hintPairsSchema } from "./_utils/scenario-schema";
import taskPrompt from "./exam-speaking-card.prompt.md";
import {
  SPEAKING_EXAM_LANGUAGES,
  SPEAKING_EXAM_VARIETIES,
  type SpeakingExam,
} from "./exam-speaking-exams";

/**
 * Not GPT-6 Luna, though cheaper: it wrote the learner's summary, role or a photo's alt in the
 * exam's language, such as a Brazilian learner's Goethe summary in German. Gemini 4 Hydrogen scored
 * 9.03 to Terra's 9.40 (18 Nov 2026), with a 31 s p95 against 17 s, at $27.87/1k against $4.06/1k.
 * Haiku 5.5 scored 8.15 at $1.64/1k on 13 cases × 2 runs (9 Dec 2026), well below Terra.
 */
const defaultModel = "openai/gpt-6.1-terra";
const fallbackModels = ["google/gemini-3.8-flash"] as const;

/** Left to itself, the model gives every try of a task the same favorite topic, such as a library. */
const TOPIC_AREAS = [
  "food and cooking",
  "sport and exercise",
  "travel and holidays",
  "shopping",
  "housing",
  "work",
  "studying and courses",
  "technology",
  "free time and hobbies",
  "nature and the environment",
  "music",
  "cinema and television",
  "reading",
  "getting around town",
  "festivals and celebrations",
  "family and friends",
  "volunteering",
  "pets and animals",
  "clothes and fashion",
  "neighbourhood life",
  "museums and art",
  "gardening",
  "games",
  "photography",
  "weather and seasons",
  "restaurants and cafés",
] as const;

/** Each photo is drawn, so code keeps the first five rather than paying for more. */
const MAX_PHOTOS = 5;

type Stimulus = GenerateExamSpeakingCardParams["task"]["stimulus"];

/* oxlint-disable eslint/sort-keys -- Structured output follows schema property order: the card before the script that runs it. */
const cardSchema = z.object({
  instructions: z.array(z.string()),
  prompts: z.array(z.string()),
  text: z.object({ title: z.string(), body: z.string() }),
  table: z.object({
    title: z.string(),
    columns: z.array(z.string()),
    rows: z.array(z.array(z.string())),
  }),
  photos: z.array(z.object({ scene: z.string(), alt: z.string() })),
  summary: z.string(),
  character: z.object({ name: z.string(), role: z.string(), place: z.string() }),
  characterBrief: z.string(),
  openingLine: z.string(),
  hints: hintPairsSchema,
});
/* oxlint-enable eslint/sort-keys */

type Card = z.infer<typeof cardSchema>;
type Material = "photos" | "table" | "text";

/** Only the material the task's stimulus needs is asked for, so no card writes material it drops. */
function cardOutputSchema(stimulus: Stimulus) {
  return cardSchema.omit({
    ...(stimulus !== "text" && { text: true }),
    ...(stimulus !== "data" && { table: true }),
    ...(stimulus !== "photos" && { photos: true }),
  });
}

export type ExamSpeakingCardOutput = Omit<Card, Material | "hints"> &
  CallHints & { photos: Card["photos"]; table: Card["table"] | null; text: Card["text"] | null };

type PreviousCard = Pick<
  ExamSpeakingCardOutput,
  "instructions" | "photos" | "prompts" | "table" | "text"
> & { task: string };

export type GenerateExamSpeakingCardParams = {
  exam: SpeakingExam;
  seed?: string;
  title: string;
  paper: string;
  task: {
    name: string;
    brief: string;
    role: "examiner" | "partner";
    minutes: number;
    stimulus: "data" | "photos" | "text" | "topic";
  };
  previous?: PreviousCard | null;
  level: CefrLevel;
  learnerLanguage: string;
  model?: string;
  useFallback?: boolean;
  reasoning?: Reasoning;
  analytics?: AiGenerationContext;
};

function buildSystemPrompt(params: GenerateExamSpeakingCardParams): string {
  const { role, stimulus } = params.task;

  const template = selectPromptVariants({
    template: taskPrompt,
    variants: {
      continues: Boolean(params.previous),
      data: stimulus === "data",
      examiner: role === "examiner",
      newTopic: !params.previous,
      partner: role === "partner",
      photos: stimulus === "photos",
      text: stimulus === "text",
    },
  });

  return fillPromptLanguages({ learnerLanguage: params.learnerLanguage, template }).replaceAll(
    "{{TARGET_LANGUAGE}}",
    () => SPEAKING_EXAM_VARIETIES[params.exam],
  );
}

function formatPrevious(previous: PreviousCard): string {
  return `\n    PREVIOUS_CARD:\n${JSON.stringify(previous, null, 2)}`;
}

function formatTopicArea(seed: string | undefined): string {
  const index =
    seed === undefined
      ? Math.floor(Math.random() * TOPIC_AREAS.length)
      : hashSeed(seed) % TOPIC_AREAS.length;

  return `\n    TOPIC_AREA: ${TOPIC_AREAS[index]}`;
}

function buildUserPrompt(params: GenerateExamSpeakingCardParams): string {
  const topic = params.previous ? formatPrevious(params.previous) : formatTopicArea(params.seed);

  return `
    EXAM: ${params.title}
    PAPER: ${params.paper}
    TASK: ${params.task.name}
    TASK_BRIEF: ${params.task.brief}
    AI_ROLE: ${params.task.role}
    MINUTES: ${params.task.minutes}
    LEVEL: ${params.level}
    TARGET_LANGUAGE: ${SPEAKING_EXAM_VARIETIES[params.exam]}
    LEARNER_LANGUAGE: ${getPromptLanguageName({ language: params.learnerLanguage })}
    ${formatCast({ country: null, language: SPEAKING_EXAM_LANGUAGES[params.exam], seed: `${params.title}:${params.task.name}:${params.seed ?? Date.now()}` })}${topic}
  `;
}

/** Material the task has no stimulus for stays empty. */
function repairCard({
  card,
  stimulus,
}: {
  card: unknown;
  stimulus: Stimulus;
}): ExamSpeakingCardOutput {
  const repaired: Omit<Card, Material> & Partial<Pick<Card, Material>> = cardOutputSchema(
    stimulus,
  ).parse(mapJsonStrings(card, replaceEmDashes));

  return {
    ...repaired,
    ...callHints(repaired.hints),
    photos: repaired.photos?.slice(0, MAX_PHOTOS) ?? [],
    table: repaired.table ?? null,
    text: repaired.text ?? null,
  };
}

/** Personal to one try, yet it holds nothing about the learner. */
export async function generateExamSpeakingCard(params: GenerateExamSpeakingCardParams) {
  const { analytics, model = defaultModel, reasoning, useFallback = true } = params;
  const systemPrompt = buildSystemPrompt(params);
  const userPrompt = buildUserPrompt(params);

  const providerOptions = buildProviderOptions({
    fallbackModels,
    model,
    serviceTier: taskServiceTier("exam-speaking-card"),
    useFallback,
  });

  const schema = cardOutputSchema(params.task.stimulus);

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
    task: "exam-speaking-card",
  });

  const data = repairCard({ card: result.output, stimulus: params.task.stimulus });

  return { data, provenance, systemPrompt, usage: result.usage, userPrompt };
}
