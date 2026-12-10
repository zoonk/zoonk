import "server-only";
import { type CefrLevel } from "@zoonk/utils/cefr";
import { mapJsonStrings } from "@zoonk/utils/json";
import { replaceEmDashes } from "@zoonk/utils/string";
import { Output, generateText } from "ai";
import { z } from "zod";
import { type AiGenerationContext } from "../../provenance/ai-generation-event";
import { runTaskGeneration } from "../../provenance/run-task-generation";
import { type Reasoning, buildProviderOptions } from "../../provider-options";
import { formatCast } from "../_utils/cast";
import { fillPromptLanguages, getPromptLanguageName } from "../_utils/prompt-language";
import { selectPromptVariants } from "../_utils/prompt-variants";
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

/* oxlint-disable eslint/sort-keys -- Structured output follows schema property order: the card before the script that runs it. */
const cardOutputSchema = z.object({
  instructions: z.array(z.string()),
  prompts: z.array(z.string()),
  text: z.object({ title: z.string(), body: z.string() }).nullable(),
  table: z
    .object({ title: z.string(), columns: z.array(z.string()), rows: z.array(z.array(z.string())) })
    .nullable(),
  photos: z.array(z.object({ scene: z.string(), alt: z.string() })),
  summary: z.string(),
  character: z.object({ name: z.string(), role: z.string(), place: z.string() }),
  characterBrief: z.string(),
  openingLine: z.string(),
  hints: z.array(z.string()),
});
/* oxlint-enable eslint/sort-keys */

export type ExamSpeakingCardOutput = z.infer<typeof cardOutputSchema>;

type PreviousCard = Pick<
  ExamSpeakingCardOutput,
  "instructions" | "photos" | "prompts" | "table" | "text"
> & { task: string };

export type GenerateExamSpeakingCardParams = {
  exam: SpeakingExam;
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

function formatTopicArea(): string {
  return `\n    TOPIC_AREA: ${TOPIC_AREAS[Math.floor(Math.random() * TOPIC_AREAS.length)]}`;
}

function buildUserPrompt(params: GenerateExamSpeakingCardParams): string {
  const topic = params.previous ? formatPrevious(params.previous) : formatTopicArea();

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
    ${formatCast({ country: null, language: SPEAKING_EXAM_LANGUAGES[params.exam], seed: `${params.title}:${params.task.name}:${Date.now()}` })}${topic}
  `;
}

/** Only the material the task uses stays: a task without photos gets none drawn. */
function repairCard({
  card,
  stimulus,
}: {
  card: ExamSpeakingCardOutput;
  stimulus: GenerateExamSpeakingCardParams["task"]["stimulus"];
}): ExamSpeakingCardOutput {
  const repaired = cardOutputSchema.parse(mapJsonStrings(card, replaceEmDashes));

  return {
    ...repaired,
    photos: stimulus === "photos" ? repaired.photos.slice(0, MAX_PHOTOS) : [],
    table: stimulus === "data" ? repaired.table : null,
    text: stimulus === "text" ? repaired.text : null,
  };
}

/** Personal to one try, yet it holds nothing about the learner. */
export async function generateExamSpeakingCard(params: GenerateExamSpeakingCardParams) {
  const { analytics, model = defaultModel, reasoning, useFallback = true } = params;
  const systemPrompt = buildSystemPrompt(params);
  const userPrompt = buildUserPrompt(params);
  const providerOptions = buildProviderOptions({ fallbackModels, model, useFallback });

  const { provenance, result } = await runTaskGeneration({
    analytics,
    generate: () =>
      generateText({
        instructions: systemPrompt,
        model,
        output: Output.object({ schema: cardOutputSchema }),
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
