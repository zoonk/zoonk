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

/** For a live call, which reaches its provider without `withLocalGateway`, so its cost isn't counted. */
export function assertLocalSpend(): void {
  if (isLocalRun() && !isTestEnvironment()) {
    assertRoomToSpend();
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

async function countOtherSpend(): Promise<void> {
  const key = localGatewayKey();
  const { error } = key ? await safeAsync(() => countSpendElsewhere({ key })) : { error: null };

  if (error) {
    logWarning("Couldn't count what other machines spent on models", { error });
  }
}

/** The list price, reported whoever's key paid; a stream carries it in its last event. */
const LIST_PRICE = /"marketCost":\s*"?(?<usd>[\d.]+(?:e-?\d+)?)/giu;

async function countAnswer({ answer, headers }: { answer: Response; headers: Headers }) {
  const { error } = await safeAsync(async () => {
    const body = await answer.text();
    const usd = Number([...body.matchAll(LIST_PRICE)].at(-1)?.groups?.usd);

    if (usd > 0) {
      recordLocalCall({
        branch: localBranch(),
        job: process.env.npm_lifecycle_event ?? basename(process.argv[1] ?? "node"),
        model: headers.get("ai-language-model-id") ?? headers.get("ai-model-id") ?? "unknown",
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
    void countAnswer({ answer: response.clone(), headers });
    return response;
  };
}
