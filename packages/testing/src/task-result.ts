import { randomUUID } from "node:crypto";

type Provenance = {
  costUsd: number;
  generatedAt: string;
  latencyMs: number;
  model: string;
  promptVersion: string;
  provider: string;
  requestedModel: string;
  runId: string;
  usage: object;
};

/** What a mocked AI task returns: its data, and a run whose details no test reads unless it sets them. */
export function taskResult<T>(
  data: T,
  { model = "openai/gpt-6-sol", ...provenance }: Partial<Provenance> = {},
) {
  return {
    data,
    provenance: {
      costUsd: 0,
      generatedAt: new Date().toISOString(),
      latencyMs: 1,
      model,
      promptVersion: "recorded",
      provider: model.split("/")[0] ?? "test",
      requestedModel: model,
      runId: randomUUID(),
      usage: {},
      ...provenance,
    },
    systemPrompt: "",
    usage: {
      inputTokenDetails: {
        cacheReadTokens: undefined,
        cacheWriteTokens: undefined,
        noCacheTokens: 0,
      },
      inputTokens: 0,
      outputTokenDetails: { reasoningTokens: undefined, textTokens: 0 },
      outputTokens: 0,
      totalTokens: 0,
    },
    userPrompt: "",
  };
}
