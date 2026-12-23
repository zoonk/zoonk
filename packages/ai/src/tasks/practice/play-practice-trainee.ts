import "server-only";
import { generateText } from "ai";
import { formatUntrustedInput } from "../../evaluate/untrusted-input";
import { type AiGenerationContext } from "../../provenance/ai-generation-event";
import { runTaskGeneration } from "../../provenance/run-task-generation";
import { type Reasoning, buildProviderOptions, taskServiceTier } from "../../provider-options";
import { fillPromptLanguages } from "../_utils/prompt-language";
import { selectPromptVariants } from "../_utils/prompt-variants";
import promptTemplate from "./play-practice-trainee.prompt.md";
import { type PracticeScene } from "./practice-page";
import { type PracticeSaid, formatPracticeTranscript } from "./practice-transcript";
import { cleanPracticeLine } from "./write-practice-line";

/** Luna already plays the made-up learner in the `live-conversation` eval. Nobody reads its lines. */
const defaultModel = "openai/gpt-6-luna";
const defaultReasoning: Reasoning = "none";
const fallbackModels = ["google/gemini-3.5-flash-lite"] as const;

export const PRACTICE_TRAINEES = ["good", "lazy", "rude"] as const;
export type PracticeTrainee = (typeof PRACTICE_TRAINEES)[number];

export type PlayPracticeTraineeParams = {
  analytics?: AiGenerationContext;
  language: string;
  model?: string;
  reasoning?: Reasoning;
  said: readonly PracticeSaid[];
  scene: Pick<PracticeScene, "offer" | "story">;
  trainee: PracticeTrainee;
  useFallback?: boolean;
};

/** An empty line is what the trainee said: nothing. */
export async function playPracticeTrainee({
  analytics,
  language,
  model = defaultModel,
  reasoning = defaultReasoning,
  said,
  scene,
  trainee,
  useFallback = true,
}: PlayPracticeTraineeParams) {
  const systemPrompt = fillPromptLanguages({
    learnerLanguage: language,
    template: selectPromptVariants({
      template: promptTemplate,
      variants: Object.fromEntries(PRACTICE_TRAINEES.map((name) => [name, name === trainee])),
    }),
  });

  /* oxlint-disable sort-keys -- The order they are read in. */
  const userPrompt = formatUntrustedInput({
    SITUATION: scene.story,
    YOU_CAN_OFFER: scene.offer,
    CONVERSATION: formatPracticeTranscript(said),
  });
  /* oxlint-enable sort-keys */

  const providerOptions = buildProviderOptions({
    fallbackModels,
    model,
    serviceTier: taskServiceTier("play-practice-trainee"),
    useFallback,
  });

  const { provenance, result } = await runTaskGeneration({
    analytics,
    generate: () =>
      generateText({
        instructions: systemPrompt,
        model,
        prompt: userPrompt,
        providerOptions,
        reasoning,
      }),
    systemPrompt: promptTemplate,
    task: "play-practice-trainee",
  });

  return {
    data: { words: cleanPracticeLine(result.text) },
    provenance,
    systemPrompt,
    usage: result.usage,
    userPrompt,
  };
}
