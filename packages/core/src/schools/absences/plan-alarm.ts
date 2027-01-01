import { type StoryStep } from "./absence-story";

/** How long the office has before everyone who answers for the school hears it too. */
const NEXT_PERSON_MS = 300_000;
/** The time a call takes. */
const CALL_MS = 900_000;
/** What starts a call or ends one. */
const CALL_STEPS = new Set<StoryStep["step"]>(["calling", "noAnswer", "reached"]);

type LiveCall = { adultId: string; at: Date; personId: string };

/**
 * Who is on the phone about a child right now, and with whom. The page, the ringing and the next alert all ask here.
 * A call is one person's with one adult: the last they began, until they say how it went. Whoever never says is taken
 * to be done after the time a call takes, or a child would have nobody.
 */
export function findCalls({ now, story }: { now: Date; story: readonly StoryStep[] }): LiveCall[] {
  const steps = story.filter(({ step }) => CALL_STEPS.has(step));
  const last = new Map(steps.map((one) => [one.personId, one]));

  return [...last.values()].flatMap(({ adultId, at, personId, step }) =>
    step === "calling" && adultId && personId && now.getTime() - at.getTime() < CALL_MS
      ? [{ adultId, at, personId }]
      : [],
  );
}

const after = (at: Date, ms: number) => new Date(at.getTime() + ms);

/**
 * Whom to tell now about a child nobody can place, and when to look again. The office hears at once. While
 * nobody is calling, everyone hears it every five minutes. It never goes quiet by itself: it ends when someone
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
  const everyone = [...first, ...others];

  if (!lastTold) {
    const tell = first.length > 0 ? [...first] : everyone;
    return { nextAt: after(now, NEXT_PERSON_MS), tell };
  }

  const calls = findCalls({ now, story });

  // Whoever says how a call went brings this forward, so it waits only for those who never say.
  if (calls.length > 0) {
    const last = Math.max(...calls.map(({ at }) => at.getTime()));
    return { nextAt: new Date(last + CALL_MS), tell: [] };
  }

  const again = after(lastTold, NEXT_PERSON_MS);

  return again > now
    ? { nextAt: again, tell: [] }
    : { nextAt: after(now, NEXT_PERSON_MS), tell: everyone };
}
