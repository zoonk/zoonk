import { readString } from "../../listening/tuner";

const OCTAVE = 12;
const CENTS = 100;
const HOLD_MS = 200;
/** A string sounds sharp as it's plucked, so which way to turn waits for it to settle. */
const SETTLE_MS = 400;
/** Cheap pegs move in jumps, so a string that takes long gets twice the room. */
const PATIENCE_MS = 10_000;
/** Only a string this close to its own note is taken for it, so a slack one isn't mistaken for the one below. */
const OWN_CENTS = 50;

type Direction = "higher" | "lower";

export type TuningView = {
  /** Below zero is flat. Null until something sounds. */
  cents: number | null;
  current: number;
  /**
   * Which way the string's sound must go, for a learner who hears it instead of seeing the needle: it
   * changes only once the string is clearly off the other way.
   */
  direction: Direction | null;
  toleranceCents: number;
  tuned: readonly boolean[];
};

function centsFrom(midi: number, open: number): number {
  const distance = midi - open;
  return Math.round((distance - OCTAVE * Math.round(distance / OCTAVE)) * CENTS);
}

/** Goes string by string, and follows the learner to another when they pluck one that's near its note. */
export function createTuning({
  inTuneCents,
  now,
  strings,
}: {
  inTuneCents: number;
  now: number;
  strings: readonly number[];
}) {
  let heldSince: number | null = null;
  let lean: { direction: Direction; since: number } | null = null;
  let since = now;

  let view: TuningView = {
    cents: null,
    current: 0,
    direction: null,
    toleranceCents: inTuneCents,
    tuned: strings.map(() => false),
  };

  function moveTo(current: number, at: number, tuned = view.tuned) {
    since = at;
    heldSince = null;
    lean = null;
    view = { cents: null, current, direction: null, toleranceCents: inTuneCents, tuned };
  }

  function turn(direction: Direction, at: number) {
    lean = lean?.direction === direction ? lean : { direction, since: at };

    if (at - lean.since >= SETTLE_MS) {
      view = { ...view, direction };
    }
  }

  /** The string plucked, when the pitch is close enough to one string's own note to say. */
  function namedString(midi: number): number | null {
    const nearest = readString({ midi, strings });
    return nearest && Math.abs(nearest.cents) <= OWN_CENTS ? nearest.stringIndex : null;
  }

  return {
    /** Takes the steady pitch the listener reads, null while nothing holds. */
    read(midi: number | null, at: number): TuningView {
      if (midi === null) {
        heldSince = null;
        lean = null;
        return view;
      }

      const named = namedString(midi);

      // One already tuned rings on while the hand moves to the next.
      if (named !== null && view.tuned[named]) {
        return view;
      }

      if (named !== null && named !== view.current) {
        moveTo(named, at);
      }

      const cents = centsFrom(midi, strings[view.current] ?? 0);
      const toleranceCents = at - since > PATIENCE_MS ? inTuneCents * 2 : inTuneCents;
      view = { ...view, cents, toleranceCents };

      if (Math.abs(cents) > toleranceCents) {
        heldSince = null;
        turn(cents < 0 ? "higher" : "lower", at);
        return view;
      }

      lean = null;
      heldSince ??= at;

      if (at - heldSince >= HOLD_MS) {
        const tuned = view.tuned.map((wasTuned, string) => wasTuned || string === view.current);
        const next = tuned.indexOf(false);
        moveTo(next === -1 ? view.current : next, at, tuned);
      }

      return view;
    },
    view: () => view,
  };
}

export function isTuned({ tuned }: TuningView): boolean {
  return tuned.every(Boolean);
}
