import { type Filter } from "@zoonk/db";

export function notExcusedOn(day: Date) {
  return {
    OR: [{ excusedUntil: { isNull: true } }, { excusedUntil: { lt: day } }],
  } satisfies Filter<"teamsWorks">;
}
