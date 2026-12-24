import "server-only";
import { toPlainLine } from "@zoonk/utils/text-repairs";
import { generateText, streamText } from "ai";
import { formatUntrustedInput } from "../../evaluate/untrusted-input";
import { type AiGenerationContext } from "../../provenance/ai-generation-event";
import { runTaskGeneration, streamTaskGeneration } from "../../provenance/run-task-generation";
import { type Reasoning, buildProviderOptions, taskServiceTier } from "../../provider-options";
import { createAnswerStream } from "../_utils/answer-stream";
import { fillPromptLanguages } from "../_utils/prompt-language";
import { selectPromptVariants } from "../_utils/prompt-variants";
import turnTemplate from "./practice-line-turn.prompt.md";
import { type PracticeScene } from "./practice-page";
import { type PracticeSaid, formatPracticeTranscript } from "./practice-transcript";
import { PRACTICE_REASONS, type PracticeTurn } from "./practice-turn";
import promptTemplate from "./write-practice-line.prompt.md";

/**
 * All three passed every check on this task's cases, and Sonnet is the only one that talks like
 * somebody in the middle of their day: Terra and Gemini answer in whole, polite sentences, even
 * with examples of how people type. At the priority tier Terra costs what Sonnet does: the same six
 * chats came to $0.0127 and $0.0126 each, in 1.5 s and 1.2 s p50. Whoever read them was a Claude
 * model too, so a reader from another maker is still missing.
 */
const defaultModel = "anthropic/claude-sonnet-5.6";
const defaultReasoning: Reasoning = "none";
const fallbackModels = ["openai/gpt-6.1-terra", "google/gemini-3.8-flash"] as const;
const TASK = "write-practice-line";
const EMPTY_LINE_MESSAGE = "AI provider returned an empty practice line";

/** What the other person knows as they speak. Their limit isn't in it, so they can't let it slip. */
type PracticeSpeaker = Pick<PracticeScene, "hides" | "person" | "story" | "wants">;

type PracticeLineInput = {
  analytics?: AiGenerationContext;
  channel: "chat" | "phone";
  language: string;
  said: readonly PracticeSaid[];
  speaker: PracticeSpeaker;
  turn: PracticeTurn;
};

export type WritePracticeLineParams = PracticeLineInput & {
  model?: string;
  reasoning?: Reasoning;
  useFallback?: boolean;
};

function buildSystemPrompt({ channel, language, turn }: PracticeLineInput): string {
  return fillPromptLanguages({
    learnerLanguage: language,
    template: selectPromptVariants({
      template: promptTemplate,
      variants: {
        chat: channel === "chat",
        knows: turn.reveal !== "none",
        phone: channel === "phone",
      },
    }),
  });
}

function getTurnPrompt({ misses = "none", reason, reveal }: PracticeTurn): string {
  const isLeaving = reason === "agrees" || reason === "hangsUp" || reason === "outOfTime";
  const isPumped = reason === "limitAsked" || reason === "holdsBack";

  return selectPromptVariants({
    template: turnTemplate,
    variants: {
      ...Object.fromEntries(PRACTICE_REASONS.map((name) => [name, name === reason])),
      missesCost: misses === "cost",
      missesNone: misses === "none",
      missesSure: misses === "sure",
      missesWhat: misses === "what",
      missesWhen: misses === "when",
      showsAll: reveal === "all" && !isLeaving,
      showsNothing: reveal === "none" && !isLeaving && !isPumped,
      showsPart: reveal === "part" && !isLeaving,
    },
  }).trim();
}

function describePerson({ person }: PracticeSpeaker): string {
  const age = person.age === null ? "" : `, ${person.age}`;
  return `${person.name}${age}, a ${person.gender}. ${person.about}. ${person.relation}.`;
}

/* oxlint-disable sort-keys -- The order they are read in: what stays the same all conversation comes first, for the cache. */
function buildUserPrompt({ said, speaker, turn }: PracticeLineInput): string {
  const scene = formatUntrustedInput({
    YOU: describePerson(speaker),
    YOU_WANT: speaker.wants,
    WHAT_HAPPENED: speaker.story,
    ...(turn.reveal !== "none" && { ONLY_YOU_KNOW: speaker.hides }),
    CONVERSATION: formatPracticeTranscript(said),
  });

  return `${scene}\n\nYOUR_MOOD: ${turn.mood}\n\nWHAT_YOU_DO_NOW:\n${getTurnPrompt(turn)}`;
}
/* oxlint-enable sort-keys */

function createOptions({
  model = defaultModel,
  reasoning = defaultReasoning,
  useFallback = true,
  ...input
}: WritePracticeLineParams) {
  return {
    instructions: buildSystemPrompt(input),
    model,
    prompt: buildUserPrompt(input),
    providerOptions: buildProviderOptions({
      fallbackModels,
      model,
      serviceTier: taskServiceTier(TASK),
      useFallback,
    }),
    reasoning,
  };
}

const PROMPT_VERSION_TEXT = `${promptTemplate}\n${turnTemplate}`;
/** A bracket that opens on a letter: "(11) 5555-0100" is a phone number. */
const STAGE_DIRECTION = /\*[^*\n]+\*|\(\p{L}[^()\n]*\)|\[\p{L}[^[\]\n]*\]/gu;
/** A line break some models write as a tag. */
const BREAK_TAG = /<br\s*\/?>/giu;
const OWN_LABEL = /^(?:OTHER|YOU)\s*:\s*/iu;

/** Each message on its own line, without the stage directions a model slips in. */
export function cleanPracticeLine(text: string): string {
  return text
    .replaceAll(BREAK_TAG, "\n")
    .split("\n")
    .map((message) =>
      toPlainLine(message.replace(OWN_LABEL, "").replaceAll(STAGE_DIRECTION, " ")).trim(),
    )
    .filter(Boolean)
    .join("\n");
}

/** For the self-test and evals: the same prompt, without streaming. */
export async function writePracticeLine(params: WritePracticeLineParams) {
  const options = createOptions(params);

  const { provenance, result } = await runTaskGeneration({
    analytics: params.analytics,
    generate: () => generateText(options),
    systemPrompt: PROMPT_VERSION_TEXT,
    task: TASK,
  });

  const words = cleanPracticeLine(result.text);

  if (!words) {
    throw new Error(EMPTY_LINE_MESSAGE);
  }

  return {
    data: { words },
    provenance,
    systemPrompt: options.instructions,
    usage: result.usage,
    userPrompt: options.prompt,
  };
}

/** `provenance` resolves once the line ends and rejects when the stream fails. */
export function streamPracticeLine(input: PracticeLineInput) {
  const answerStream = createAnswerStream({ task: TASK });

  const { generation, provenance } = streamTaskGeneration({
    analytics: input.analytics,
    model: defaultModel,
    stream: () => streamText({ ...createOptions(input), ...answerStream.options }),
    systemPrompt: PROMPT_VERSION_TEXT,
    task: TASK,
  });

  return { generation, provenance, wroteWords: answerStream.wroteWords };
}
