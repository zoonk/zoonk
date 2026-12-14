import "server-only";
import { waitUntil } from "@vercel/functions";
import { type AiGeneration } from "@zoonk/ai/provenance/ai-generation-sink";
import { reportFailure } from "@zoonk/utils/logger";
import { type AiCallRow, toAiCallRow, writeAiCalls } from "./write-ai-calls";

const FLUSH_DELAY_MS = 1000;
const MAX_BATCH = 200;

type Queue = { flush: Promise<void> | null; rows: AiCallRow[] };

declare global {
  /** On `globalThis` for the same reason as the sinks: bundles don't share module state. */
  var zoonkAiCallQueue: Queue | undefined;
  var zoonkAiCallStarts: Queue | undefined;
}

async function flushQueue(queue: Queue): Promise<void> {
  const rows = queue.rows.splice(0);
  queue.flush = null;

  if (rows.length === 0) {
    return;
  }

  await writeAiCalls(rows).catch((error: unknown) => {
    reportFailure("Could not save AI calls", { details: { rows: rows.length }, error });
  });
}

function scheduleFlush(queue: Queue, delay: number): Promise<void> {
  if (delay > 0 && queue.rows.length >= MAX_BATCH) {
    return flushQueue(queue);
  }

  queue.flush ??= new Promise<void>((resolve) => {
    setTimeout(resolve, delay);
  }).then(() => flushQueue(queue));

  return queue.flush;
}

export function logAiCall(generation: AiGeneration): Promise<void> | void {
  if (generation.pending) {
    // Persist before dispatch, batching concurrent calls such as a memory search in one turn.
    globalThis.zoonkAiCallStarts ??= { flush: null, rows: [] };
    globalThis.zoonkAiCallStarts.rows.push(toAiCallRow(generation));
    return scheduleFlush(globalThis.zoonkAiCallStarts, 0);
  }

  globalThis.zoonkAiCallQueue ??= { flush: null, rows: [] };
  globalThis.zoonkAiCallQueue.rows.push(toAiCallRow(generation));
  waitUntil(scheduleFlush(globalThis.zoonkAiCallQueue, FLUSH_DELAY_MS));
}
