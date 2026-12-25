/** What a fake model call returns beside its data. */
export function modelRun(now: Date) {
  return {
    provenance: {
      generatedAt: now.toISOString(),
      latencyMs: 1,
      model: "google/gemini-3.5-flash-lite",
      promptVersion: "test",
      provider: "google",
      requestedModel: "google/gemini-3.5-flash-lite",
      runId: "test-run",
      usage: {},
    },
    systemPrompt: "",
    // oxlint-disable-next-line typescript/no-unsafe-type-assertion -- Nothing reads what a fake run used.
    usage: {} as never,
    userPrompt: "",
  };
}
