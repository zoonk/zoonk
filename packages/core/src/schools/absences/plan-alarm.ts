import { type StoryStep } from "./absence-story";

/** How long the office has before everyone who answers for the school hears it too. */
const NEXT_PERSON_MS = 300_000;
/** Someone said they're calling, and nobody has written where the child is. */
const STILL_OPEN_MS = 900_000;
/** What starts a call or ends one. */
const CALL_STEPS = new Set<StoryStep["step"]>(["calling", "noAnswer", "reached"]);

/**
 * The call somebody is on: the last one, until they say how it went. A person who never says is taken to be done
 * after the time a call takes, or a child would have nobody.
 */
export function findCall({
  now,
  story,
}: {
  now: Date;
  story: readonly StoryStep[];
}): StoryStep | null {
  const call = story.findLast(({ step }) => CALL_STEPS.has(step));
  const isOn = call?.step === "calling" && now.getTime() - call.at.getTime() < STILL_OPEN_MS;
  return isOn ? call : null;
}

const after = (at: Date, ms: number) => new Date(at.getTime() + ms);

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
  const since = story.slice(story.findLastIndex(({ step }) => step === "alarm") + 1);
  const lastTold = since.findLast(({ step }) => step === "told")?.at;
  const last = since.findLast(({ step }) => CALL_STEPS.has(step));
  // A phone that rang out leaves the child with nobody again. One somebody answered doesn't: they're still on it.
  const taken = last?.step === "noAnswer" ? undefined : last?.at;
  const everyone = [...first, ...others];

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
