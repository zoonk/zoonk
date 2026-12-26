import { appendFileSync } from "node:fs";
import { type AiGeneration } from "@zoonk/ai/provenance/ai-generation-sink";

/** What this run's model calls cost so far. */
export const spend = { usd: 0 };

/** Stands in for the ledger, which isn't kept in a test run. Each call is kept as it ends, since a run that fails has still paid for them. */
export async function captureAiGeneration(generation: AiGeneration): Promise<void> {
  spend.usd += generation.provenance.costUsd ?? 0;

  if (process.env.MODEL_CALLS_FILE) {
    appendFileSync(
      process.env.MODEL_CALLS_FILE,
      `${JSON.stringify({ at: new Date().toISOString(), ...generation })}\n`,
    );
  }
}

export async function captureUnansweredCall(): Promise<void> {
  // It cost nothing.
}
