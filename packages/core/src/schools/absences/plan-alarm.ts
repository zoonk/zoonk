import { MS_PER_MINUTE } from "@zoonk/utils/date";
import { type StoryStep } from "./absence-story";

/** How long the office has before everyone who answers for the school hears it too. */
export const NEXT_PERSON_MS = 5 * MS_PER_MINUTE;
/** Someone said they're calling, and nobody has written where the child is. */
const STILL_OPEN_MS = 15 * MS_PER_MINUTE;

/**
 * Whom to tell now about a child nobody can place, and when to look again. The office hears at once. While
 * nobody takes it, everyone hears it every five minutes. It never goes quiet by itself: it ends when someone
 * writes where the child is.
 */
export function planAlarm({
  first,
  now,
  others,
  story,
}: {
  /** Who keeps the families' phones. */
  first: readonly string[];
  now: Date;
  /** The rest of those who answer for the whole school. */
  others: readonly string[];
  story: readonly StoryStep[];
}): { nextAt: Date; tell: string[] } {
  const raisedAt = story.findLast(({ step }) => step === "alarm")?.at ?? now;
  const since = story.filter(({ at }) => at >= raisedAt);
  const lastTold = since.findLast(({ step }) => step === "told")?.at;
  const taken = since.findLast(({ step }) => step === "calling")?.at;
  const everyone = [...first, ...others];
  const after = (at: Date, ms: number) => new Date(at.getTime() + ms);

  if (!lastTold) {
    const tell = first.length > 0 ? [...first] : everyone;
    return { nextAt: after(now, NEXT_PERSON_MS), tell };
  }

  const latest = taken && taken > lastTold ? taken : lastTold;
  const again = after(latest, taken ? STILL_OPEN_MS : NEXT_PERSON_MS);

  return again > now
    ? { nextAt: again, tell: [] }
    : { nextAt: after(now, taken ? STILL_OPEN_MS : NEXT_PERSON_MS), tell: everyone };
}
