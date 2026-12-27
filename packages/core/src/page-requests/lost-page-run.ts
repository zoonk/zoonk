import { type PageRequest } from "@zoonk/db";
import { MS_PER_HOUR } from "@zoonk/utils/date";

/** A run started before this has died: the longest takes well under an hour. */
export function getLatestLostStart(now: Date): Date {
  return new Date(now.getTime() - MS_PER_HOUR);
}

/** A run that died never says it failed, so staff can ask again without waiting for the daily sweep. */
export function isPageRunLost({
  now,
  request: { owedAt, state },
}: {
  now: Date;
  request: Pick<PageRequest, "owedAt" | "state">;
}): boolean {
  return state === "making" && owedAt !== null && owedAt < getLatestLostStart(now);
}
