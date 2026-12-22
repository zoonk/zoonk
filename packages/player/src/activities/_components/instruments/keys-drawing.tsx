"use client";

import { semitones } from "@zoonk/core/library/activities/templates/_utils/music";
import { type PositionOf } from "@zoonk/core/library/instruments/play-position-contract";
import { useExtracted } from "next-intl";
import { isBlackKey } from "../../_utils/music-notes";
import { FingerMark, HINT_CLASS, InstrumentDrawing } from "./drawing";
import { DRAWING_WIDTH } from "./drawing-size";

const HEIGHT = 226;
const WHITE_HEIGHT = 190;
const BLACK_HEIGHT = 112;
const BLACK_SHARE = 0.62;
const FEWEST_WHITES = 8;
const OCTAVE = 12;
const MIDDLE_C = 60;
/** C and F start the two groups of keys a learner can find by looking. */
const LANDMARKS = new Set([0, semitones("P4")]);
const MARK_FROM_END = 32;
const LARGEST_MARK = 19;
const DOT = 4;

function isWhite(midi: number): boolean {
  return !isBlackKey(midi);
}

function whitesIn(from: number, to: number): number[] {
  return Array.from({ length: to - from + 1 }, (_, index) => from + index).filter((midi) =>
    isWhite(midi),
  );
}

function startOf(lowest: number): number {
  return LANDMARKS.has(lowest % OCTAVE) ? lowest : startOf(lowest - 1);
}

function endOf(from: number, highest: number): number {
  return isWhite(highest) && whitesIn(from, highest).length >= FEWEST_WHITES
    ? highest
    : endOf(from, highest + 1);
}

export function KeysDrawing({
  isHinted,
  nameOf,
  position,
  positions,
}: {
  /** Whether help lights up this key. */
  isHinted: (midi: number) => boolean;
  nameOf: (midi: number) => string;
  position: PositionOf<"keys">;
  /** Everything the part plays, so the keyboard stays still while the hands move. */
  positions: readonly PositionOf<"keys">[];
}) {
  const t = useExtracted();
  const played = positions.flatMap(({ keys }) => keys.map((key) => key.midi));
  const from = startOf(Math.min(...played));
  const whites = whitesIn(from, endOf(from, Math.max(...played)));
  const last = whites.at(-1) ?? from;
  const width = DRAWING_WIDTH / whites.length;
  const blackWidth = width * BLACK_SHARE;
  const isLit = (midi: number) => position.keys.some((key) => key.midi === midi) && isHinted(midi);
  const hands = [...new Set(position.keys.map((key) => key.hand))];

  const xOf = (midi: number) => {
    const before = whitesIn(from, midi).length;
    return isWhite(midi) ? before * width - width / 2 : before * width;
  };

  const blacks = Array.from({ length: last - from }, (_, index) => from + index).filter((midi) =>
    isBlackKey(midi),
  );

  return (
    <InstrumentDrawing height={HEIGHT}>
      {whites.map((midi, index) => (
        <g key={midi}>
          <rect
            className="fill-white stroke-neutral-400 dark:fill-neutral-200 dark:stroke-neutral-500"
            height={WHITE_HEIGHT}
            rx={6}
            strokeWidth={1.5}
            width={width}
            x={index * width}
            y={1}
          />
          {isLit(midi) && (
            <rect
              className={HINT_CLASS}
              height={WHITE_HEIGHT}
              rx={6}
              width={width}
              x={index * width}
              y={1}
            />
          )}
          {midi % OCTAVE === 0 && !position.keys.some((key) => key.midi === midi) && (
            <text
              fontSize={14}
              className="fill-neutral-600 font-medium"
              textAnchor="middle"
              x={xOf(midi)}
              y={WHITE_HEIGHT - MARK_FROM_END + DOT}
            >
              {nameOf(midi)}
            </text>
          )}
          {midi === MIDDLE_C && (
            <circle
              className="fill-neutral-500"
              cx={xOf(midi)}
              cy={WHITE_HEIGHT - DOT * 2}
              r={DOT}
            />
          )}
        </g>
      ))}

      {blacks.map((midi) => (
        <g key={midi}>
          <rect
            className="fill-neutral-800 dark:fill-neutral-900"
            height={BLACK_HEIGHT}
            rx={4}
            width={blackWidth}
            x={xOf(midi) - blackWidth / 2}
            y={1}
          />
          {isLit(midi) && (
            <rect
              className={HINT_CLASS}
              height={BLACK_HEIGHT}
              rx={4}
              width={blackWidth}
              x={xOf(midi) - blackWidth / 2}
              y={1}
            />
          )}
        </g>
      ))}

      {position.keys.map((key) => (
        <KeyMark
          finger={key.finger}
          isBlack={isBlackKey(key.midi)}
          key={key.midi}
          width={isBlackKey(key.midi) ? blackWidth : width}
          x={xOf(key.midi)}
        />
      ))}

      {hands.map((hand) => (
        <text
          fontSize={16}
          className="fill-foreground font-medium"
          key={hand}
          textAnchor={hand === "left" ? "start" : "end"}
          x={hand === "left" ? 0 : DRAWING_WIDTH}
          y={HEIGHT - DOT * 2}
        >
          {hand === "left" ? t("Left hand") : t("Right hand")}
        </text>
      ))}
    </InstrumentDrawing>
  );
}

/** The key keeps its own shade in the dark, so the mark on it takes the key's opposite. */
function KeyMark({
  finger,
  isBlack,
  width,
  x,
}: {
  finger: number | null;
  isBlack: boolean;
  width: number;
  x: number;
}) {
  const radius = Math.min(LARGEST_MARK, width / 2 - 2);
  const y = (isBlack ? BLACK_HEIGHT : WHITE_HEIGHT) - MARK_FROM_END - DOT;

  return (
    <g
      className={
        isBlack
          ? "[--background:var(--color-neutral-900)] [--foreground:var(--color-white)]"
          : "[--background:var(--color-white)] [--foreground:var(--color-neutral-950)]"
      }
    >
      <FingerMark finger={finger} radius={radius} x={x} y={y} />
    </g>
  );
}
