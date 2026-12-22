"use client";

import { type PlayDrawing } from "@zoonk/core/library/instruments/play-position-contract";
import { cn } from "@zoonk/ui/lib/utils";
import { ArrowDownIcon, ArrowUpIcon, CheckIcon } from "lucide-react";
import { useExtracted } from "next-intl";
import { stringWidths } from "../_components/instruments/string-widths";
import { useStringName } from "../_utils/use-music-labels";
import { PlayStageBody, PlayStageFrame } from "./play-stage";
import { StepName } from "./step-name";
import { type TuningView } from "./tuning";

const WIDEST_CENTS = 120;
const HALF = 50;

function placeOf(cents: number): number {
  return HALF + (Math.max(-WIDEST_CENTS, Math.min(WIDEST_CENTS, cents)) / WIDEST_CENTS) * HALF;
}

const DIRECTION_CLASS = "size-[min(44cqi,40cqb,20rem)]";
const DIRECTION_STROKE = 2.5;

const STRINGS = {
  box: 160,
  end: 156,
  letter: 18,
  letterX: 16,
  ring: { radius: 8, width: 4 },
  start: 58,
};

/** The strings as they lie on the neck, with an open ring on the one to pluck. */
function StringToPluck({
  current,
  names,
  widths,
}: {
  current: number;
  names: readonly string[];
  widths: readonly number[];
}) {
  const gap = STRINGS.box / names.length;
  const { radius, width } = STRINGS.ring;

  return (
    <svg
      aria-hidden="true"
      className={DIRECTION_CLASS}
      viewBox={`0 0 ${STRINGS.box} ${STRINGS.box}`}
    >
      {names.map((name, string) => {
        const y = STRINGS.box - gap * (string + 1 / 2);
        const isCurrent = string === current;

        return (
          // oxlint-disable-next-line react/no-array-index-key -- A string is its place on the neck; two can share a name.
          <g key={string}>
            <text
              className={isCurrent ? "fill-foreground font-semibold" : "fill-muted-foreground"}
              dominantBaseline="central"
              fontSize={STRINGS.letter}
              textAnchor="middle"
              x={STRINGS.letterX}
              y={y}
            >
              {name}
            </text>
            {isCurrent && (
              <circle
                className="stroke-foreground fill-none"
                cx={STRINGS.start - radius - width}
                cy={y}
                r={radius}
                strokeWidth={width}
              />
            )}
            <line
              className={isCurrent ? "stroke-foreground" : "stroke-foreground/25"}
              strokeWidth={widths[string]}
              x1={STRINGS.start}
              x2={STRINGS.end}
              y1={y}
              y2={y}
            />
          </g>
        );
      })}
    </svg>
  );
}

type Turn = "done" | NonNullable<TuningView["direction"]>;

/** What to do with the peg, once the string has settled enough to say. */
function readTurn({ cents, direction, toleranceCents }: TuningView): Turn | null {
  return cents !== null && Math.abs(cents) <= toleranceCents ? "done" : direction;
}

function TurnMark({ turn }: { turn: Turn }) {
  const mark = {
    "aria-hidden": true,
    className: cn(DIRECTION_CLASS, turn === "done" && "text-success-text"),
    strokeWidth: DIRECTION_STROKE,
  };

  if (turn === "done") {
    return <CheckIcon {...mark} />;
  }

  return turn === "higher" ? <ArrowUpIcon {...mark} /> : <ArrowDownIcon {...mark} />;
}

function useTurnWords(): (turn: Turn | null) => string {
  const t = useExtracted();

  return (turn) => {
    if (turn === "higher") {
      return t({
        description: "The title while a string sounds too low: turn its peg to make it tighter.",
        message: "Tighten the string",
      });
    }

    return turn === "lower"
      ? t({
          description: "The title while a string sounds too high: turn its peg to make it looser.",
          message: "Loosen the string",
        })
      : t("Tune each string");
  };
}

/** One string at a time: which way its sound must go, and how near it is. */
export function TunerView({
  strings,
  tuning,
}: {
  strings: Extract<PlayDrawing, { strings: unknown }>["strings"];
  tuning: TuningView;
}) {
  const stringName = useStringName();
  const turnWords = useTurnWords();
  const { cents, current, toleranceCents, tuned } = tuning;
  const string = strings[current];
  const turn = readTurn(tuning);
  const zone = placeOf(toleranceCents) - placeOf(-toleranceCents);

  return (
    <PlayStageFrame>
      <p className="text-title text-center">{turnWords(turn)}</p>
      <PlayStageBody className="flex-row">
        <StepName
          className="flex-1 [--step-name-room:calc(50cqi-1.5rem)]"
          name={string ? stringName(string.written) : ""}
        />
        <span className="flex flex-1 justify-center">
          {turn ? (
            <TurnMark turn={turn} />
          ) : (
            <StringToPluck
              current={current}
              names={strings.map((item) => stringName(item.written))}
              widths={stringWidths(strings.map((item) => item.midi))}
            />
          )}
        </span>
      </PlayStageBody>

      <div aria-hidden="true" className="relative mx-auto h-16 w-full max-w-2xl">
        <span className="bg-surface-3 absolute inset-x-0 top-1/2 h-1.5 -translate-y-1/2 rounded-full" />
        <span
          className="border-success bg-success/15 absolute inset-y-0 left-1/2 min-w-10 -translate-x-1/2 rounded-xl border-2"
          style={{ width: `${zone}%` }}
        />
        {cents !== null && (
          <span
            className="bg-foreground absolute inset-y-2 w-2.5 -translate-x-1/2 rounded-full transition-[left] motion-reduce:transition-none"
            style={{ left: `${placeOf(cents)}%` }}
          />
        )}
      </div>

      <ol
        aria-hidden="true"
        className="mx-auto flex w-full max-w-2xl shrink-0 justify-between gap-2"
        dir="ltr"
      >
        {strings.map((item, index) => {
          const isTuned = tuned[index];

          return (
            <li
              className={cn(
                "flex size-12 items-center justify-center rounded-full text-lg font-semibold",
                isTuned ? "bg-success/15 text-success-text" : "bg-muted text-foreground",
                index === current && "bg-foreground text-background forced-fill",
              )}
              key={item.midi}
            >
              {isTuned ? <CheckIcon className="size-5" /> : stringName(item.written)}
            </li>
          );
        })}
      </ol>
    </PlayStageFrame>
  );
}
