import { type KeptDay } from "@zoonk/core/schools/day/get-kept-day";
import { safeAsync } from "@zoonk/utils/error";
import { logWarning } from "@zoonk/utils/logger";
import { forget, keep, readKept } from "./kept-store";

const NAME = "day";

export async function readKeptDay(): Promise<KeptDay | null> {
  const { data, error } = await safeAsync(() => readKept(NAME));

  if (error) {
    logWarning("This phone couldn't read the day it kept:", error);
  }

  // oxlint-disable-next-line typescript/no-unsafe-type-assertion -- Only `keepDay` writes this name.
  return (data?.[0]?.value as KeptDay | undefined) ?? null;
}

/**
 * Keeps today's classes for a room with no signal, and says whose they are. For someone who
 * has no work at a school, or who is signed out, the last person's day goes. With no signal it's the one kept before.
 */
export async function keepDay(): Promise<KeptDay | null> {
  const { data, error } = await safeAsync(async () => {
    const response = await fetch("/api/day");

    if (!response.ok) {
      throw new Error(`The day answered ${response.status}`);
    }

    // oxlint-disable-next-line typescript/no-unsafe-type-assertion -- The app's own route answers with this shape.
    const day = (await response.json()) as KeptDay | null;

    await (day ? keep({ name: NAME, value: day }) : forget(NAME));
    return day;
  });

  if (error) {
    logWarning("Today is the one this phone already had:", error);
    return readKeptDay();
  }

  return data;
}
