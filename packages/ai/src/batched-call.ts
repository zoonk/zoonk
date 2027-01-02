import { createHash } from "node:crypto";
import { safeAsync } from "@zoonk/utils/error";
import { reportFailure } from "@zoonk/utils/logger";
import { NoObjectGeneratedError } from "ai";
import { type BatchedAnswer, type HeldCall, answerCall, holdCall } from "./batch-turn";
import { zoonkGateway } from "./gateway";

/** Each batch holds one request, so nothing in it waits for another's. */
const REQUEST_ID = "call";

/**
 * How a task makes its one model call: `now`, or in a batch, which costs about half and answers within a
 * day. A batch takes two turns: `start` sends the call, and `batchId` reads what came back. A workflow asks
 * through `askModel`, and its step through `takeCallTurn`. Never batch what somebody may open while it's
 * being written.
 */
export type CallTurn = "now" | "start" | { batchId: string };

export type CallAnswer<T> = { answer: T } | { batchId: string };

/**
 * The gateway refuses its own options, such as the fallback models, on a request inside a batch, and takes
 * them for the whole one. A batch has a price of its own, so the call's tier and speed stay behind.
 */
function toBatch({ modelId, params }: HeldCall) {
  const { abortSignal: _signal, headers: _headers, includeRawChunks: _raw, ...options } = params;
  const { gateway = {}, ...providerOptions } = options.providerOptions ?? {};
  const { serviceTier: _tier, speed: _speed, ...routing } = gateway;

  return {
    request: {
      id: REQUEST_ID,
      modelId,
      options: { ...options, providerOptions },
      type: "text" as const,
    },
    routing,
  };
}

/** The same call sent twice is one batch, so a step that runs again never pays again. */
async function startBatch({ call, key }: { call: HeldCall; key: string }): Promise<string> {
  const batch = toBatch(call);
  const hash = createHash("sha256").update(JSON.stringify(batch)).digest("hex");

  const { batchId } = await zoonkGateway
    .experimental_batch()
    .doStartBatch({
      providerOptions: { gateway: { ...batch.routing, idempotencyKey: `${key}:${hash}` } },
      requests: [batch.request],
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

/** The work is done either way, so without this nobody would know that it cost twice as much. */
function reportFullPrice(key: "late" | "refused" | "unanswered", error?: unknown): void {
  reportFailure("A call that could wait was made at full price", { error, key });
}

/** Null when it gave no answer, which costs nothing. One that's still going by now is stopped first. */
async function readBatch(batchId: string): Promise<BatchedAnswer | null> {
  if (await isBatchPending(batchId)) {
    await zoonkGateway.experimental_batch().doCancelBatch?.({ batchId });
    reportFullPrice("late");
    return null;
  }

  const results = await zoonkGateway.experimental_batch().doGetBatchResults({ batchId });

  for await (const item of results) {
    if (item.id === REQUEST_ID && item.type === "text" && item.status === "succeeded") {
      return withBatchPrice(item.result);
    }
  }

  reportFullPrice("unanswered");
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
    reportFullPrice("refused", error);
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
    reportFullPrice("unanswered", error);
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
