import { type Filter } from "@zoonk/db";
/** Coming back clears it, in the morning of the day they're due or when it's said. */
export function isAwayOn(day: Date, { awayFrom }: { awayFrom: Date | null }): boolean {
  return awayFrom !== null && awayFrom <= day;
}

export function hereOn(day: Date) {
  return {
    OR: [{ awayFrom: { isNull: true } }, { awayFrom: { gt: day } }],
  } satisfies Filter<"teamsPeople">;
}
