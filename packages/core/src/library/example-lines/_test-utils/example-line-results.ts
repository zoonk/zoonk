import { generateExampleLines } from "@zoonk/ai/tasks/variants/example-lines";
import { taskResult } from "@zoonk/testing/task-result";
import { vi } from "vitest";

export function lineResult(lines: (string | null)[]) {
  return taskResult({ lines });
}

export function mockLines(lines: (string | null)[]) {
  vi.mocked(generateExampleLines).mockResolvedValueOnce(lineResult(lines));
}
