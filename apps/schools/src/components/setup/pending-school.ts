import { uuidSchema } from "@zoonk/utils/uuid-schema";
import { z } from "zod";

const STORAGE_KEY = "zoonk-new-school";
const FRESH_MS = 3_600_000;

const pendingSchema = z.object({ at: z.number(), key: uuidSchema() });

/**
 * They pressed to open it and had to log in first, so it opens when this same tab is back. An address
 * alone never does, since anybody can write one.
 */
export function keepPending(key: string): void {
  try {
    sessionStorage.setItem(STORAGE_KEY, JSON.stringify({ at: Date.now(), key }));
    // oxlint-disable-next-line zoonk/no-silent-catch -- They press once more after logging in.
  } catch {
    // A browser that blocks storage asks for one more press.
  }
}

/** The press this tab waited with, once. */
export function takePending(): string | null {
  try {
    const kept = sessionStorage.getItem(STORAGE_KEY);
    sessionStorage.removeItem(STORAGE_KEY);
    const { data } = pendingSchema.safeParse(JSON.parse(kept ?? "null"));
    return data && Date.now() - data.at < FRESH_MS ? data.key : null;
    // oxlint-disable-next-line zoonk/no-silent-catch -- The same: with nothing kept, they press.
  } catch {
    return null;
  }
}
