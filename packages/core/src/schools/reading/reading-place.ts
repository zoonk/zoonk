import { MS_PER_MINUTE } from "@zoonk/utils/date";
import { z } from "zod";
import { type PieceOfVoice } from "./piece-of-voice";

/** Fewer words than this, or fewer read right, and a number would say more about us than about the child. */
const FEWEST_WORDS = 15;
const LEAST_RIGHT = 0.6;

/** `Work.place` while someone reads aloud: where they are, by position. Never what was heard. */
const placeSchema = z.object({
  at: z.int().nonnegative(),
  /** This beginning's own. What comes back for an earlier one is thrown away. */
  attemptId: z.string(),
  /** The piece somebody is hearing right now. One sent again meanwhile isn't heard twice. */
  hearing: z.int().nonnegative().nullable(),
  /** Something wasn't heard on our side, so no number can be right. */
  isBroken: z.boolean(),
  kind: z.literal("reading"),
  missed: z.array(z.int().nonnegative()),
  /** Reading time so far, from the first word to the last. */
  ms: z.int().nonnegative(),
  /** How many pieces were taken, so one sent twice counts once. */
  pieces: z.int().nonnegative(),
  /** Quiet since the last word. It's reading time only if another word comes. */
  quietMs: z.int().nonnegative(),
  /** Everything sent for this try, whichever time they began again. */
  sentMs: z.int().nonnegative(),
});

export type ReadingPlace = z.infer<typeof placeSchema>;

/** Nothing of an earlier try but how much of a voice it took. */
export function startPlace({
  attemptId,
  sentMs,
}: Pick<ReadingPlace, "attemptId" | "sentMs">): ReadingPlace {
  return {
    at: 0,
    attemptId,
    hearing: null,
    isBroken: false,
    kind: "reading",
    missed: [],
    ms: 0,
    pieces: 0,
    quietMs: 0,
    sentMs,
  };
}

export function readPlace(work: { place: unknown }): ReadingPlace | null {
  return placeSchema.safeParse(work.place).data ?? null;
}

/** Takes the next piece before anyone hears it, with its length counted against the day's. */
export function takePiece({ ms, place }: { ms: number; place: ReadingPlace }): ReadingPlace {
  const { pieces, sentMs } = place;
  return { ...place, hearing: pieces, pieces: pieces + 1, sentMs: sentMs + ms };
}

/** Adds a heard piece's time: quiet counts between words, and not before the first or after the last. */
export function addPiece({
  hasWords,
  piece: { ms, quietEndMs, quietStartMs },
  place,
}: {
  hasWords: boolean;
  piece: PieceOfVoice;
  place: ReadingPlace;
}): ReadingPlace {
  const next = { ...place, hearing: null };

  if (!hasWords) {
    return place.ms === 0 ? next : { ...next, quietMs: place.quietMs + ms };
  }

  const before = place.ms === 0 ? -quietStartMs : place.quietMs;
  return { ...next, ms: place.ms + before + ms - quietEndMs, quietMs: quietEndMs };
}

/** `Work.firstRead` of a reading aloud: numbers, and the words to say again by their place in the text. */
const readingSchema = z.object({
  isSure: z.boolean(),
  kind: z.literal("reading"),
  missed: z.array(z.int().nonnegative()),
  /** Words read right a minute. */
  pace: z.int().nonnegative(),
  /** How many words they got to. */
  read: z.int().nonnegative(),
  /** How much of a voice it took, which a day has only so much of. */
  sentMs: z.int().nonnegative().default(0),
});

export type Reading = z.infer<typeof readingSchema>;

export const NO_READING: Reading = {
  isSure: false,
  kind: "reading",
  missed: [],
  pace: 0,
  read: 0,
  sentMs: 0,
};

export function scoreReading({ at, hearing, isBroken, missed, ms, sentMs }: ReadingPlace): Reading {
  const right = at - missed.length;

  if (isBroken || hearing !== null || ms <= 0 || at < FEWEST_WORDS || right / at < LEAST_RIGHT) {
    return { ...NO_READING, sentMs };
  }

  return {
    isSure: true,
    kind: "reading",
    missed,
    pace: Math.round((right * MS_PER_MINUTE) / ms),
    read: at,
    sentMs,
  };
}

export function readReading(work: { firstRead: unknown }): Reading | null {
  return readingSchema.safeParse(work.firstRead).data ?? null;
}

/** How much of a voice one try has taken, whether it's over or still going. */
export function readSentMs(work: { firstRead: unknown; place: unknown }): number {
  return readPlace(work)?.sentMs ?? readReading(work)?.sentMs ?? 0;
}
