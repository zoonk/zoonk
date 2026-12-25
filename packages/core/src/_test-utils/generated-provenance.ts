import { randomUUID } from "node:crypto";

type Provenance<At> = { generatedAt: At; model: string; promptVersion: string; runId: string };

/** What wrote a generated row. A row stored directly takes its time as a Date: pass `generatedAt`. */
export function generatedProvenance(overrides?: Partial<Provenance<string>>): Provenance<string>;
export function generatedProvenance(
  overrides: Partial<Provenance<Date>> & { generatedAt: Date },
): Provenance<Date>;
export function generatedProvenance(
  overrides: Partial<Provenance<Date | string>> = {},
): Provenance<Date | string> {
  return {
    generatedAt: "2026-09-26T12:00:00.000Z",
    model: "openai/gpt-6-sol",
    promptVersion: "test-prompt",
    runId: `test-run-${randomUUID()}`,
    ...overrides,
  };
}
