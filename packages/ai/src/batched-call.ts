import { createHash } from "node:crypto";
import { safeAsync } from "@zoonk/utils/error";
import { logWarning } from "@zoonk/utils/logger";
import { NoObjectGeneratedError } from "ai";
import { type BatchedAnswer, type HeldCall, answerCall, holdCall } from "./batch-turn";
import { zoonkGateway } from "./gateway";

/** Each batch holds one request, so nothing in it waits for another's. */
const REQUEST_ID = "call";

/**
 * How a task makes its one model call: `now`, or in a batch, which costs about half and answers within a
 * day. A batch takes two turns: `start` sends the call, and `batchId` reads what came back.
 */
export type CallTurn = "now" | "start" | { batchId: string };

export type CallAnswer<T> = { answer: T } | { batchId: string };

function toRequest({ modelId, params }: HeldCall) {
  const { abortSignal: _signal, headers: _headers, includeRawChunks: _raw, ...options } = params;
  return { id: REQUEST_ID, modelId, options, type: "text" as const };
}

/** The same call sent twice is one batch, so a step that runs again never pays again. */
async function startBatch({ call, key }: { call: HeldCall; key: string }): Promise<string> {
  const request = toRequest(call);
  const hash = createHash("sha256").update(JSON.stringify(request)).digest("hex");

  const { batchId } = await zoonkGateway
    .experimental_batch()
    .doStartBatch({
      providerOptions: { gateway: { idempotencyKey: `${key}:${hash}` } },
      requests: [request],
    });

  return batchId;
}

export async function isBatchPending(batchId: string): Promise<boolean> {
  const { status } = await zoonkGateway.experimental_batch().doGetBatchStatus({ batchId });
  return status === "pending";
}

function withBatchPrice(answer: BatchedAnswer): BatchedAnswer {
  const { providerMetadata } = answer;

  return {
    ...answer,
    providerMetadata: {
      ...providerMetadata,
      gateway: { ...providerMetadata?.gateway, serviceTier: "batch" },
    },
    // Named as we asked for it, which our price list knows, and not by the provider's own id.
    response: { ...answer.response, modelId: undefined },
  };
}

/** Null when the batch failed, expired or was cancelled, which costs nothing. */
async function readBatch(batchId: string): Promise<BatchedAnswer | null> {
  const results = await zoonkGateway.experimental_batch().doGetBatchResults({ batchId });

  for await (const item of results) {
    if (item.id === REQUEST_ID && item.type === "text" && item.status === "succeeded") {
      return withBatchPrice(item.result);
    }
  }

  return null;
}

async function startOrAsk<T>({
  ask,
  key,
}: {
  ask: () => Promise<T>;
  key: string;
}): Promise<CallAnswer<T>> {
  const held = await holdCall(ask);

  if ("answer" in held) {
    return held;
  }

  const { data: batchId, error } = await safeAsync(() => startBatch({ call: held.call, key }));

  if (error) {
    logWarning("A batch couldn't start, so its call is made now", { error });
    return { answer: await ask() };
  }

  return { batchId };
}

async function readOrAsk<T>({
  ask,
  batchId,
}: {
  ask: () => Promise<T>;
  batchId: string;
}): Promise<T> {
  const batched = await readBatch(batchId);

  if (!batched) {
    return ask();
  }

  const { data, error } = await safeAsync(() => answerCall(batched, ask));

  if (!error) {
    return data;
  }

  // Reading it again would find the same answer, so one that doesn't fit is asked for again.
  if (NoObjectGeneratedError.isInstance(error)) {
    return ask();
  }

  throw error;
}

/** `ask` runs a task that makes one model call. `key` names whose work it is, for a batch started twice. */
export async function takeCallTurn<T>({
  ask,
  key,
  turn,
}: {
  ask: () => Promise<T>;
  key: string;
  turn: CallTurn;
}): Promise<CallAnswer<T>> {
  if (turn === "start") {
    return startOrAsk({ ask, key });
  }

  return { answer: await (turn === "now" ? ask() : readOrAsk({ ask, batchId: turn.batchId })) };
}
