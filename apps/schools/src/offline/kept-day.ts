import { type KeptDay } from "@zoonk/core/schools/day/get-kept-day";
import { safeAsync } from "@zoonk/utils/error";
import { logWarning } from "@zoonk/utils/logger";
import { forgetEverything, keep, readKept } from "./kept-store";

const NAME = "day";
/** Often enough to know who joined this morning, rarely enough to cost nothing. */
const FRESH_MS = 900_000;

type Kept = KeptDay & { readAt: number };

async function readOwn(): Promise<Kept | null> {
  const { data, error } = await safeAsync(() => readKept(NAME));

  if (error) {
    logWarning("This phone couldn't read the day it kept:", error);
  }

  // oxlint-disable-next-line typescript/no-unsafe-type-assertion -- Only `keepDay` writes this name.
  return (data?.[0]?.value as Kept | undefined) ?? null;
}

export async function readKeptDay(): Promise<KeptDay | null> {
  return readOwn();
}

/**
 * Keeps today's classes for a room with no signal. Anyone who takes no attendance, or who is signed out,
 * leaves nothing of the last person here.
 */
export async function keepDay({ isAnew }: { isAnew: boolean }): Promise<void> {
  const kept = await readOwn();

  if (!isAnew && kept && Date.now() - kept.readAt < FRESH_MS) {
    return;
  }

  const { error } = await safeAsync(async () => {
    const response = await fetch("/api/day");

    if (!response.ok) {
      return;
    }

    // oxlint-disable-next-line typescript/no-unsafe-type-assertion -- The app's own route answers with this shape.
    const day = (await response.json()) as KeptDay | null;

    await (day ? keep(NAME, { ...day, readAt: Date.now() } satisfies Kept) : forgetEverything());
  });

  if (error) {
    logWarning("Today wasn't kept on this phone:", error);
  }
}
