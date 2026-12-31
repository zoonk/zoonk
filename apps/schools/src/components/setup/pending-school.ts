import { uuidSchema } from "@zoonk/utils/uuid-schema";
import { z } from "zod";
import { type ChosenSchool } from "./chosen-school";

const STORAGE_KEY = "zoonk-new-school";
const FRESH_MS = 3_600_000;

const pendingSchema = z.object({ at: z.number(), chosen: z.string(), key: uuidSchema() });

/** The same for what was pressed and for what the address brings back, whatever order it's in. */
const toName = (chosen: ChosenSchool) =>
  chosen.from === "list"
    ? chosen.id
    : [
        chosen.from,
        chosen.name,
        chosen.place,
        chosen.from === "typed" && chosen.town,
        chosen.isUniversity,
      ].join("|");

/**
 * They pressed to open it and had to log in first, so it opens when this same tab is back. An address
 * alone never does, since anybody can write one.
 */
export function keepPending({ chosen, key }: { chosen: ChosenSchool; key: string }): void {
  try {
    sessionStorage.setItem(
      STORAGE_KEY,
      JSON.stringify({ at: Date.now(), chosen: toName(chosen), key }),
    );
    // oxlint-disable-next-line zoonk/no-silent-catch -- They press once more after logging in.
  } catch {
    // A browser that blocks storage asks for one more press.
  }
}

/** The press this tab waited with, once, and only for the school it was about. */
export function takePending(chosen: ChosenSchool): string | null {
  try {
    const kept = sessionStorage.getItem(STORAGE_KEY);
    sessionStorage.removeItem(STORAGE_KEY);
    const { data } = pendingSchema.safeParse(JSON.parse(kept ?? "null"));

    return data && data.chosen === toName(chosen) && Date.now() - data.at < FRESH_MS
      ? data.key
      : null;
    // oxlint-disable-next-line zoonk/no-silent-catch -- The same: with nothing kept, they press.
  } catch {
    return null;
  }
}
