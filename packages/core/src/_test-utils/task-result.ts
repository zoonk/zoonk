const PROVENANCE = {
  generatedAt: new Date().toISOString(),
  latencyMs: 1,
  model: "openai/gpt-6-luna",
  promptVersion: "v-test",
  provider: "openai",
  requestedModel: "openai/gpt-6-luna",
  runId: "run-test",
  usage: {},
};

/** What every mocked AI task returns beside its data. */
export function taskResult<T>(data: T) {
  return {
    data,
    provenance: PROVENANCE,
    systemPrompt: "",
    // oxlint-disable-next-line typescript/no-unsafe-type-assertion -- Core never reads the token usage.
    usage: undefined as never,
    userPrompt: "",
  };
}
