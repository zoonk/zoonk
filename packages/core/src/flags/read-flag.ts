import "server-only";
import { createClient } from "@vercel/flags-core";

/** The API's Vercel project owns the flags; Main reads them through a Project Connection. */
const FLAGS_PROJECT_ID = "prj_LVdYxpVrGJDYdiu9ky9eE4BmBvUh";

/** Guest claims read a flag inside a 5-second transaction, and the SDK tries 3 times. */
const FETCH_TIMEOUT_MS = 1000;

const client = createClient({
  fetch: (input, init) => {
    const timeout = AbortSignal.timeout(FETCH_TIMEOUT_MS);
    const signal = init?.signal ? AbortSignal.any([init.signal, timeout]) : timeout;
    return fetch(input, { ...init, signal });
  },
  projectId: FLAGS_PROJECT_ID,
});

/**
 * Vercel bills every request that reads a flag, even from memory, so a page's read goes through a
 * shared `"use cache"` leaf. Outside Vercel, where no flag is set, it's always the default.
 */
export async function readFlag<Value extends boolean | number>(
  key: string,
  defaultValue: Value,
): Promise<Value> {
  if (process.env.VERCEL !== "1") {
    return defaultValue;
  }

  const { value } = await client.evaluate<Value>(key, defaultValue);
  return value ?? defaultValue;
}
