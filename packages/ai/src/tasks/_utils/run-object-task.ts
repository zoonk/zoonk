import { type FilePart, type FlexibleSchema, type ModelMessage, Output, generateText } from "ai";
import { type PromptTrainingInput } from "../../data-protection";
import { type TaskGenerationInput, runTaskGeneration } from "../../provenance/run-task-generation";
import {
  type FallbackModel,
  type Reasoning,
  type ServedSpeed,
  type ServiceTier,
  buildProviderOptions,
} from "../../provider-options";
import { failFilteredAnswer, failUnfinishedAnswer } from "./filtered-answer";

type PromptFile = {
  data: string | Uint8Array;
  mediaType: string;
  providerOptions?: FilePart["providerOptions"];
};

/** `label` is what the text calls the file, said right before it. */
type LabeledFile = PromptFile & { label: string };

export type ObjectTaskInput<TOutput> = TaskGenerationInput &
  PromptTrainingInput & {
    abortSignal?: AbortSignal;
    /**
     * Throws for an answer nobody can use. The call then counts as failed, so whoever pays for the
     * run isn't billed for it.
     */
    assertUsable?: (output: TOutput) => void;
    fallbackModels: readonly FallbackModel[];
    file?: PromptFile;
    files?: readonly LabeledFile[];
    model: string;
    reasoning?: Reasoning;
    schema: FlexibleSchema<TOutput>;
    serviceTier: ServiceTier | undefined;
    speed?: ServedSpeed;
    useFallback: boolean;
    userPrompt: string;
    /** The text the prompt's version comes from, when what's sent varies per call. */
    versionedPrompt?: string;
  };

function toPrompt({
  file,
  files = [],
  userPrompt,
}: {
  file?: PromptFile;
  files?: readonly LabeledFile[];
  userPrompt: string;
}): string | ModelMessage[] {
  if (!file && files.length === 0) {
    return userPrompt;
  }

  return [
    {
      content: [
        { text: userPrompt, type: "text" },
        ...(file ? [{ ...file, type: "file" as const }] : []),
        ...files.flatMap(({ label, ...labeled }) => [
          { text: label, type: "text" as const },
          { ...labeled, type: "file" as const },
        ]),
      ],
      role: "user",
    },
  ];
}

/** One model call that answers with an object. An answer cut off or filtered before one throws. */
export async function runObjectTask<TOutput>({
  abortSignal,
  assertUsable,
  fallbackModels,
  file,
  files,
  model,
  reasoning,
  schema,
  serviceTier,
  speed,
  systemPrompt,
  useFallback,
  userPrompt,
  versionedPrompt = systemPrompt,
  ...run
}: ObjectTaskInput<TOutput>) {
  const providerOptions = buildProviderOptions({
    fallbackModels,
    model,
    reasoning,
    serviceTier,
    speed,
    useFallback,
  });

  const { provenance, result } = await runTaskGeneration({
    ...run,
    generate: async () => {
      const answer = await failUnfinishedAnswer(
        generateText({
          abortSignal,
          instructions: systemPrompt,
          model,
          output: Output.object({ schema }),
          prompt: toPrompt({ file, files, userPrompt }),
          providerOptions,
          reasoning,
        }),
      );

      if (assertUsable) {
        failFilteredAnswer(answer);
        assertUsable(answer.output);
      }

      return answer;
    },
    systemPrompt: versionedPrompt,
  });

  failFilteredAnswer(result);

  return { provenance, result };
}
