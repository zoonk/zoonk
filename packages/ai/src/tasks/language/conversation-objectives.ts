import "server-only";
import { Output, generateText } from "ai";
import { z } from "zod";
import { formatUntrustedInput } from "../../evaluate/untrusted-input";
import { type AiGenerationContext } from "../../provenance/ai-generation-event";
import { runTaskGeneration } from "../../provenance/run-task-generation";
import { type Reasoning, buildProviderOptions, taskServiceTier } from "../../provider-options";
import { fillPromptLanguages, getLanguagePromptContext } from "../_utils/prompt-language";
import {
  type ConversationTurn,
  formatConversationTranscript,
} from "./_utils/conversation-transcript";
import testPrompt from "./conversation-objectives-test.prompt.md";
import basePrompt from "./conversation-objectives.prompt.md";
import { type SpeakingMockExam } from "./exam-speaking-exams";

/**
 * GPT-Live delegates only to the client, so the voice model can't call a tool to mark objectives
 * and a text model reads the transcript after each learner answer, while the call goes on. On 25
 * cases (11 Nov 2026), Muse Ember without reasoning got all 25 at 0.9 s p50 and 1.3 s p95 for
 * $0.14/1k; Luna missed a finished TOEFL repetition at 1.8 s p50 and 3.3 s p95 for $0.16/1k. A
 * blind read found 22 ties and 1 Ember win. Ember's default reasoning triples its cost for no gain.
 * Muse Ember 1.1 replaced 1.0 on 9 Dec 2026: on 25 cases it got 98% (1.0 96%) at 1.1 s against
 * 1.5 s p50 and 3.0 s against 14.9 s p95 for $0.12 against $0.17/1k at list price. Haiku 5.5
 * without reasoning got 86% at $0.21/1k on 25 cases × 2 runs (9 Dec 2026).
 */
const defaultModel = "meta/muse-ember-1.1";
const defaultReasoning: Reasoning = "none";
const fallbackModels = ["openai/gpt-6-luna", "google/gemini-3.5-flash-lite"] as const;

const testSystemPrompt = `${basePrompt}\n${testPrompt}`;

export type CheckConversationObjectivesParams = {
  /** Only the objectives not reached yet. */
  objectives: { description: string; label: string }[];
  situation: string;
  characterNotes: string;
  /** Learner turns are untrusted input. */
  turns: ConversationTurn[];
  /** Unset or null for a role play. */
  exam?: SpeakingMockExam | null;
  targetLanguage: string;
  targetRegion?: string | null;
  learnerLanguage: string;
  model?: string;
  useFallback?: boolean;
  reasoning?: Reasoning;
  analytics?: AiGenerationContext;
};

/** Labels come from our scenario, so the model can only answer with one of them. */
function buildSchema(labels: [string, ...string[]]) {
  return z.object({
    goodbye: z.boolean(),
    met: z.array(z.object({ label: z.enum(labels), learnerWords: z.string() })),
  });
}

export type CheckConversationObjectivesSchema = z.infer<ReturnType<typeof buildSchema>>;

function buildUserPrompt(params: CheckConversationObjectivesParams): string {
  const languages = getLanguagePromptContext({
    targetLanguage: params.targetLanguage,
    targetRegion: params.targetRegion,
    userLanguage: params.learnerLanguage,
  });

  const objectives = params.objectives
    .map((objective) => `- "${objective.label}": ${objective.description}`)
    .join("\n");

  const transcript = formatConversationTranscript({
    labels: { character: "CHARACTER", learner: "LEARNER" },
    turns: params.turns,
  });

  return `
    TARGET_LANGUAGE: ${languages.targetLanguageName}
    SITUATION: ${params.situation}
    CHARACTER_NOTES: ${params.characterNotes}
    OBJECTIVES:
${objectives}

${formatUntrustedInput({ TRANSCRIPT: transcript })}
  `;
}

/**
 * Only through the learner's own words, all of it, and understood rather than perfect. The same
 * read says whether the call's last exchange was a mutual goodbye, so the app can hang up.
 */
export async function checkConversationObjectives(params: CheckConversationObjectivesParams) {
  const {
    analytics,
    model = defaultModel,
    reasoning = defaultReasoning,
    useFallback = true,
  } = params;

  const [first, ...rest] = params.objectives.map((objective) => objective.label);

  if (!first) {
    throw new Error("A check needs at least one open objective.");
  }

  const systemPrompt = fillPromptLanguages({
    ...params,
    template: params.exam ? testSystemPrompt : basePrompt,
  });

  const userPrompt = buildUserPrompt(params);

  const providerOptions = buildProviderOptions({
    fallbackModels,
    model,
    serviceTier: taskServiceTier("conversation-objectives"),
    useFallback,
  });

  const { provenance, result } = await runTaskGeneration({
    analytics,
    generate: () =>
      generateText({
        instructions: systemPrompt,
        model,
        output: Output.object({ schema: buildSchema([first, ...rest]) }),
        prompt: userPrompt,
        providerOptions,
        reasoning,
      }),
    systemPrompt,
    task: "conversation-objectives",
  });

  return { data: result.output, provenance, systemPrompt, usage: result.usage, userPrompt };
}
