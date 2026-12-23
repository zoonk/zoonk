import "server-only";
import { setTimeout as wait } from "node:timers/promises";
import { waitUntil } from "@vercel/functions";
import { type AiGeneration } from "@zoonk/ai/provenance/ai-generation-sink";
import { reportFailure } from "@zoonk/utils/logger";
import { savePaidCall } from "./save-paid-call";
import { type AiCallRow, toAiCallRow, writeAiCalls } from "./write-ai-calls";

const MAX_BATCH = 200;

type Batch = { flush: Promise<void>; rows: AiCallRow[] };

declare global {
  /** On `globalThis` for the same reason as the sinks: bundles don't share module state. */
  var zoonkAiCallQueue: Batch | undefined;
  var zoonkAiCallStarts: Batch | undefined;
}

function queueCall(generation: AiGeneration): Promise<void> {
  const key = generation.pending ? "zoonkAiCallStarts" : "zoonkAiCallQueue";
  const batch = globalThis[key];
  const row = toAiCallRow(generation);

  if (batch && batch.rows.length < MAX_BATCH) {
    batch.rows.push(row);
    return batch.flush;
  }

  const rows = [row];

  const flush = wait(0).then(async () => {
    if (globalThis[key]?.rows === rows) {
      globalThis[key] = undefined;
    }

    await writeAiCalls(rows).catch((error: unknown) => {
      reportFailure("Could not save AI calls", { details: { rows: rows.length }, error });
    });
  });

  globalThis[key] = { flush, rows };
  return flush;
}

/** A company's call is saved before its caller goes on, and a failed save fails that caller. */
export function logAiCall(generation: AiGeneration): Promise<void> | void {
  const holdId = generation.context?.holdId;

  if (holdId) {
    return savePaidCall({ holdId, row: toAiCallRow(generation) });
  }

  const flush = queueCall(generation);

  if (generation.pending) {
    return flush;
  }

  waitUntil(flush);
}
