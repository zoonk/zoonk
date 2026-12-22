import { type PlayPosition } from "@zoonk/core/library/instruments/play-position-contract";
import { DRAWING_WIDTH } from "./drawing-size";

export type Press = { finger: number | null; fret: number; midi: number };

const LABEL_X = 15;
const OPEN_X = 48;
const NUT_X = 72;
const END_X = DRAWING_WIDTH - 2;
const EDGE = 26;
const FRETS = 4;
/** The nut stays in sight up to here, since a beginner counts frets from it. */
const FRETS_FROM_NUT = 7;
const MANY_STRINGS = 5;
const GAP = { few: 58, many: 46 };
const NUMBER_ROOM = 22;
const OCTAVE = 12;
/** Where a teacher sticks the first tapes: a whole step, two, a fourth and a fifth above the open string. */
const TAPES = { fifth: 7, fourth: 5, third: 4, whole: 2 };
const REACH_ROOM = 0.7;

export type NeckLayout = ReturnType<typeof layoutNeck>;

export function pressesOf(position: PlayPosition, strings: number): (Press | null)[] {
  if (position.kind === "frets") {
    return position.strings;
  }

  return Array.from({ length: strings }, (_, index) =>
    position.kind === "string" && position.string === index ? position : null,
  );
}

/** Four frets hold most shapes; the window moves up only for a part that needs it. */
function fretWindow(frets: readonly number[]): { count: number; first: number } {
  const highest = Math.max(FRETS, ...frets);
  const lowest = Math.min(highest, ...frets);
  const first = highest <= FRETS_FROM_NUT ? 1 : Math.min(lowest, highest - FRETS + 1);
  return { count: highest - first + 1, first };
}

/** Without frets a finger lands on the exact spot, and the spots get closer up the string. */
function stringShare(semitones: number): number {
  return 1 - 2 ** (-semitones / OCTAVE);
}

/** Where everything on a neck sits. It holds every shape of the part, so it stays still while the hand moves. */
export function layoutNeck({
  hasFrets,
  isFlipped,
  positions,
  strings,
}: {
  hasFrets: boolean;
  isFlipped: boolean;
  positions: readonly PlayPosition[];
  strings: number;
}) {
  const gap = strings > MANY_STRINGS ? GAP.many : GAP.few;
  const bottom = EDGE + (strings - 1) * gap;

  const frets = positions
    .flatMap((position) => pressesOf(position, strings))
    .flatMap((press) => (press && press.fret > 0 ? [press.fret] : []));

  const { count, first } = hasFrets ? fretWindow(frets) : { count: 0, first: 1 };
  const farthest = Math.max(TAPES.fourth, ...frets);
  const fretWidth = (END_X - NUT_X) / Math.max(1, count);
  const flip = (x: number) => (isFlipped ? DRAWING_WIDTH - x : x);

  const xOf = (fret: number) =>
    flip(
      hasFrets
        ? NUT_X + (fret - first) * fretWidth + fretWidth / 2
        : NUT_X + (stringShare(fret) / stringShare(farthest + REACH_ROOM)) * (END_X - NUT_X),
    );

  return {
    bottom,
    endX: flip(END_X),
    firstFret: first,
    guides: hasFrets
      ? Array.from({ length: count }, (_, index) => flip(NUT_X + (index + 1) * fretWidth))
      : Object.values(TAPES)
          .filter((tape) => tape <= farthest)
          .map((tape) => xOf(tape)),
    hasFrets,
    height: bottom + EDGE + (first > 1 ? NUMBER_ROOM : 0),
    labelX: flip(LABEL_X),
    nutX: flip(NUT_X),
    openX: flip(OPEN_X),
    top: EDGE,
    xOf,
    yOf: (string: number) => EDGE + (strings - 1 - string) * gap,
  };
}
