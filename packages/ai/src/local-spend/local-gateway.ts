import { basename } from "node:path";
import { GatewayInvalidRequestError } from "@ai-sdk/gateway";
import { safeAsync } from "@zoonk/utils/error";
import { logWarning } from "@zoonk/utils/logger";
import { isTestEnvironment } from "../_utils/is-test-environment";
import {
  MISSING_LOCAL_KEY,
  countSpendElsewhere,
  localBranch,
  localGatewayKey,
  recordLocalCall,
  refuseLocalSpend,
} from "./local-budget";

/**
 * Production and preview deployments run on Vercel. Everything else (an eval, a re-read, a dev
 * server, a script, a cloud agent) runs on a contributor's machine and spends the local budget;
 * `vercel dev` sets `VERCEL` too, with `VERCEL_ENV=development`.
 */
export function isLocalRun(): boolean {
  return !process.env.VERCEL || process.env.VERCEL_ENV === "development";
}

/** The Gateway SDK retries unknown failures, so a refusal is an error it never retries. */
function assertRoomToSpend(): void {
  const refusal = refuseLocalSpend({ branch: localBranch() });

  if (refusal) {
    throw new GatewayInvalidRequestError({ message: refusal });
  }
}

/** Before a call that reaches its provider without `withLocalGateway`: a live call or Azure Speech. */
export function assertLocalSpend(): void {
  if (isLocalRun() && !isTestEnvironment()) {
    assertRoomToSpend();
  }
}

/** After a call `assertLocalSpend` let through. */
export function countLocalSpend(cost: { model: string; usd: number | undefined }): void {
  if (isLocalRun() && !isTestEnvironment()) {
    void countCost(async () => cost);
  }
}

/**
 * Every gateway call from a contributor's machine carries these headers. It goes out only with an AI
 * Gateway key, and carries its branch as a reporting tag.
 */
export function toLocalGatewayHeaders(init?: HeadersInit): Headers {
  const headers = new Headers(init);

  if (headers.get("ai-gateway-auth-method") === "oidc" || !headers.get("authorization")) {
    throw new GatewayInvalidRequestError({ message: MISSING_LOCAL_KEY });
  }

  headers.set("ai-reporting-tags", localBranch());
  return headers;
}

let otherSpend: Promise<void> | undefined;

/** Asked before every call, since a server can run for days. After a failure it isn't asked again. */
async function countOtherSpend(): Promise<void> {
  const key = localGatewayKey();
  const { error } = key ? await safeAsync(() => countSpendElsewhere({ key })) : { error: null };

  if (error) {
    logWarning("Couldn't count what other machines spent on models", { error });
    return;
  }

  otherSpend = undefined;
}

/** The list price, reported whoever's key paid; a stream carries it in its last event. */
const LIST_PRICE = /"marketCost":\s*"?(?<usd>[\d.]+(?:e-?\d+)?)/giu;

async function countCost(readCost: () => Promise<{ model: string; usd: number | undefined }>) {
  const { error } = await safeAsync(async () => {
    const { model, usd } = await readCost();

    if (usd) {
      recordLocalCall({
        branch: localBranch(),
        job: process.env.npm_lifecycle_event ?? basename(process.argv[1] ?? "node"),
        model,
        usd,
      });
    }
  });

  if (error) {
    logWarning("Couldn't count what a model call cost", { error });
  }
}

/** Refuses a call the owner's limits don't cover, and counts what each answer cost. */
export function withLocalGateway(send: typeof fetch = globalThis.fetch): typeof fetch {
  return async (input, init) => {
    const headers = toLocalGatewayHeaders(init?.headers);
    await (otherSpend ??= countOtherSpend());
    assertRoomToSpend();
    const response = await send(input, { ...init, headers });
    const answer = response.clone();

    void countCost(async () => ({
      model: headers.get("ai-language-model-id") ?? headers.get("ai-model-id") ?? "unknown",
      usd: Number([...(await answer.text()).matchAll(LIST_PRICE)].at(-1)?.groups?.usd),
    }));

    return response;
  };
}
