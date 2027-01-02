import { safeAsync } from "@zoonk/utils/error";
import { isTestEnvironment } from "../_utils/is-test-environment";
import { meterAiCost } from "../ai-lock";
import { type AiGenerationContext } from "./ai-generation-event";
import { type TaskProvenance } from "./task-provenance";

export type AiGeneration = {
  context?: AiGenerationContext;
  failed?: true;
  pending?: true;
  provenance: TaskProvenance;
  /** Matches the task's eval id. */
  task: string;
};

type AiGenerationSink = (generation: AiGeneration) => Promise<void> | void;

declare global {
  /**
   * Next.js bundles instrumentation, routes and workflow steps separately, so a module variable set
   * in `register()` isn't the one tasks would read.
   */
  var zoonkAiGenerationSinks: Map<string, AiGenerationSink> | undefined;
}

/** Sinks are kept by name, so registering one again (a hot reload) replaces it. */
export function registerAiGenerationSink(name: string, sink: AiGenerationSink): void {
  globalThis.zoonkAiGenerationSinks ??= new Map();
  globalThis.zoonkAiGenerationSinks.set(name, sink);
}

const LEDGER = "ai-calls";

/**
 * A sink never fails a generation that already finished, except the ledger's save of a call a
 * company pays for: losing that would lose a charge, so its work fails where someone sees it.
 */
async function send({
  generation,
  name,
  sink,
}: {
  generation: AiGeneration;
  name: string;
  sink: AiGenerationSink;
}): Promise<void> {
  if (name === LEDGER && generation.context?.holdId) {
    await sink(generation);
    return;
  }

  await safeAsync(async () => sink(generation));
}

/** An unanswered call belongs only in the ledger. A cost meter must never bill it. */
export async function captureUnansweredCall(attempt: AiGeneration): Promise<void> {
  const log = globalThis.zoonkAiGenerationSinks?.get(LEDGER);

  // One that failed may have been billed, and nobody said how much.
  if (attempt.failed) {
    meterAiCost(null);
  }

  if (log && !isTestEnvironment()) {
    await send({ generation: attempt, name: LEDGER, sink: log });
  }
}

/** Tests never send anything. */
export async function captureAiGeneration(generation: AiGeneration): Promise<void> {
  meterAiCost(generation.provenance.costUsd ?? null);

  const sinks = globalThis.zoonkAiGenerationSinks;

  if (!sinks || isTestEnvironment()) {
    return;
  }

  await Promise.all([...sinks].map(([name, sink]) => send({ generation, name, sink })));
}
