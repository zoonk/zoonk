import { MONTHS_PER_YEAR, addDays, addMonths, latest } from "@zoonk/utils/calendar-day";
import { isSaid } from "../../../requirements/claims";
import { type LawCard } from "../../../requirements/requirement-contract";
import { type Place, holdsIn } from "../../../requirements/where";

/** A day some laws count from that nobody here told us: a signature, the end of a certificate, their last day. */
export const UNKNOWN_DAYS = ["event", "expiry", "leaving"] as const;
type UnknownDay = (typeof UNKNOWN_DAYS)[number];

export type KeptFor = {
  /** The last of the days we know. Null with none. */
  until: Date | null;
  /** While there's one, the record stays, since nothing says it's over. */
  waitsFor: UnknownDay | null;
};

/** One for another place than the card's own is held to all of it. */
function listClauses({ places, proof }: LawCard, place: Place) {
  const said = proof.keepFor.filter((clause) => isSaid<typeof proof.keepFor>(clause));
  const isHere = holdsIn(places, place) !== "no";

  return said.filter(
    (clause) => !isHere || !clause.for?.places || holdsIn(clause.for.places, place) !== "no",
  );
}

/**
 * The longest any clause of a law may want it kept in that place, whatever the company said is its own. `leftOn` is
 * the person's last day. With no day and nothing to wait for, no law we know asks, and it goes with the person.
 */
export function getKeptFor({
  card,
  doneOn,
  leftOn = null,
  place,
  validUntil,
}: {
  card: LawCard | null;
  doneOn: Date;
  leftOn?: Date | null;
  place: Place;
  validUntil: Date | null;
}): KeptFor {
  const starts = { event: null, expiry: validUntil, leaving: leftOn, training: doneOn };

  const ends = (card ? listClauses(card, place) : []).map(({ after, days = 0, years }) => ({
    after,
    until: starts[after] && addDays(addMonths(starts[after], years * MONTHS_PER_YEAR), days),
  }));

  const known = ends.flatMap(({ until }) => until ?? []);
  const unknown = new Set(ends.flatMap(({ after, until }) => (until ? [] : [after])));

  return {
    until: known.length > 0 ? latest(...known) : null,
    waitsFor: UNKNOWN_DAYS.find((day) => unknown.has(day)) ?? null,
  };
}
