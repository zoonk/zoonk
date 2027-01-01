import { MS_PER_HOUR, MS_PER_MINUTE } from "@zoonk/utils/date";
import { z } from "zod";

/** `asked` is whom the student picked, `told` who heard, and `goes` who said they're on their way. */
const TOLD_STEPS = ["asked", "goes", "told"] as const;

/** `Concern.told`, oldest first. */
const toldSchema = z.array(
  z.object({ at: z.coerce.date(), personId: z.string(), step: z.enum(TOLD_STEPS) }),
);

export type ToldStep = z.output<typeof toldSchema>[number];

export function readTold(value: unknown): ToldStep[] {
  return toldSchema.parse(value);
}

/** Once everyone knows and nobody has gone, they hear again this often. */
const NOBODY_WENT_MS = 3 * MS_PER_HOUR;
/** Someone said they'd go, and nobody has written that they talked. */
const NOT_CLOSED_MS = 24 * MS_PER_HOUR;

function latest(steps: readonly ToldStep[]): number {
  return Math.max(...steps.map(({ at }) => at.getTime()));
}

/** Who's on their way, among those who answer today: whoever left or was replaced isn't coming. */
export function findGoing({
  helperIds,
  told,
}: {
  helperIds: readonly string[];
  told: readonly ToldStep[];
}): string | null {
  const last = told.findLast(
    ({ personId, step }) => step === "goes" && helperIds.includes(personId),
  );

  return last?.personId ?? null;
}

/** Whoever the student picked answers first, then the others in the school's order. */
function inTurn(helperIds: readonly string[], told: readonly ToldStep[]): string[] {
  const asked = told.find(({ step }) => step === "asked")?.personId;
  return helperIds.toSorted((a, b) => Number(b === asked) - Number(a === asked));
}

/**
 * Whom to tell now about a student who needs a person, and when to look again. The one the student picked, or else the
 * first the school named, hears at once. While nobody says they're going, the next one hears each time the school's minutes run
 * out. It never goes quiet by itself: it ends when someone writes that they talked.
 */
export function planTelling({
  askedAt,
  helperIds,
  minutes,
  now,
  told,
}: {
  askedAt: Date;
  /** Who answers, in order, among those who still work there. */
  helperIds: readonly string[];
  minutes: number;
  now: Date;
  told: readonly ToldStep[];
}): { nextAt: Date; tell: string[] } {
  const byHelpers = told.filter(({ personId }) => helperIds.includes(personId));
  const sent = byHelpers.filter(({ step }) => step === "told");
  const after = (ms: number) => new Date(now.getTime() + ms);

  if (findGoing({ helperIds, told })) {
    const again = latest(byHelpers.filter(({ step }) => step !== "asked")) + NOT_CLOSED_MS;
    // Whoever goes may stop working here meanwhile, and then it's the next one's turn.
    const nextAt = after(minutes * MS_PER_MINUTE);

    return { nextAt, tell: again <= now.getTime() ? [...helperIds] : [] };
  }

  const known = new Set(sent.map(({ personId }) => personId));

  const turns = inTurn(helperIds, told).map((personId, index) => ({
    at: new Date(askedAt.getTime() + index * minutes * MS_PER_MINUTE),
    personId,
  }));

  const waiting = turns.filter(({ personId }) => !known.has(personId));

  if (waiting.length > 0) {
    const next = waiting.find(({ at }) => at > now);

    return {
      nextAt: next?.at ?? after(NOBODY_WENT_MS),
      tell: waiting.filter(({ at }) => at <= now).map(({ personId }) => personId),
    };
  }

  const again = sent.length > 0 ? latest(sent) + NOBODY_WENT_MS : now.getTime();

  return again <= now.getTime()
    ? { nextAt: after(NOBODY_WENT_MS), tell: [...helperIds] }
    : { nextAt: new Date(again), tell: [] };
}

/** Who knows by now, whether or not a message reached them: the page tells them too. */
export function listWhoKnows({
  askedAt,
  helperIds,
  minutes,
  now,
  told,
}: Parameters<typeof planTelling>[0]): string[] {
  const { tell } = planTelling({ askedAt, helperIds, minutes, now, told });
  const heard = told.filter(({ step }) => step !== "asked").map(({ personId }) => personId);
  const known = new Set([...heard, ...tell]);
  return inTurn(helperIds, told).filter((id) => known.has(id));
}
