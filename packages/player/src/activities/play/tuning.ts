import { readString } from "../../listening/tuner";

const OCTAVE = 12;
const CENTS = 100;
const HOLD_MS = 200;
/** Cheap pegs move in jumps, so a string that takes long gets twice the room. */
const PATIENCE_MS = 10_000;
/** Only a string this close to its own note is taken for it, so a slack one isn't mistaken for the one below. */
const OWN_CENTS = 50;

export type TuningView = {
  /** Below zero is flat. Null until something sounds. */
  cents: number | null;
  current: number;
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
  let since = now;

  let view: TuningView = {
    cents: null,
    current: 0,
    toleranceCents: inTuneCents,
    tuned: strings.map(() => false),
  };

  function moveTo(current: number, at: number, tuned = view.tuned) {
    since = at;
    heldSince = null;
    view = { cents: null, current, toleranceCents: inTuneCents, tuned };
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
        return view;
      }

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
