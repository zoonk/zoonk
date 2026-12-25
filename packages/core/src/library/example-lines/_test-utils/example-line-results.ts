import { randomUUID } from "node:crypto";
import { generateExampleLines } from "@zoonk/ai/tasks/variants/example-lines";
import { vi } from "vitest";

export function lineResult(lines: (string | null)[]) {
  return {
    data: { lines },
    provenance: {
      generatedAt: new Date().toISOString(),
      latencyMs: 1,
      model: "openai/gpt-6-luna",
      promptVersion: "test",
      provider: "test",
      requestedModel: "openai/gpt-6-luna",
      runId: randomUUID(),
      usage: {},
    },
    systemPrompt: "",
    // oxlint-disable-next-line typescript/no-unsafe-type-assertion -- No test reads the token counts.
    usage: {} as never,
    userPrompt: "",
  };
}

export function mockLines(lines: (string | null)[]) {
  vi.mocked(generateExampleLines).mockResolvedValueOnce(lineResult(lines));
}
