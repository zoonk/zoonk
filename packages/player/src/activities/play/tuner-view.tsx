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

/** On a phone lying on its side, the string to tune takes one half and the meter the other. */
const SIDEWAYS_CLASS = {
  asked:
    "[@media(height<32em)]:landscape:col-start-1 [@media(height<32em)]:landscape:row-span-3 [@media(height<32em)]:landscape:row-start-1 [@media(height<32em)]:landscape:h-full",
  frame:
    "[@media(height<32em)]:landscape:grid [@media(height<32em)]:landscape:grid-flow-col [@media(height<32em)]:landscape:grid-cols-2 [@media(height<32em)]:landscape:grid-rows-[1fr_auto_1fr] [@media(height<32em)]:landscape:gap-x-8 [@media(height<32em)]:landscape:gap-y-2 [@media(height<32em)]:landscape:py-1",
  strings: "[@media(height<32em)]:landscape:size-[min(22cqi,90cqb)]",
  title: "[@media(height<32em)]:landscape:items-end [@media(height<32em)]:landscape:self-end",
};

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
      className={cn("size-[min(44cqi,40cqb,20rem)]", SIDEWAYS_CLASS.strings)}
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

const TURN_MARKS = {
  done: { Icon: CheckIcon, className: "text-success-text row-start-1 self-end" },
  higher: { Icon: ArrowUpIcon, className: "row-start-1 self-end" },
  lower: { Icon: ArrowDownIcon, className: "row-start-3" },
};

function TurnMark({ turn }: { turn: Turn }) {
  const { Icon, className } = TURN_MARKS[turn];

  return (
    <Icon
      aria-hidden="true"
      className={cn("col-start-1 h-full max-h-[min(56cqi,9rem)] w-auto", className)}
      strokeWidth={2.5}
      viewBox="2.5 2.5 19 19"
    />
  );
}

/** Every title keeps its room, so nothing under it moves when one takes a second line. */
const TITLES: readonly Turn[] = ["done", "higher", "lower"];

function useTurnWords(): (turn: Turn) => string {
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
    <PlayStageFrame className={SIDEWAYS_CLASS.frame}>
      <div className={cn("text-title grid text-center", SIDEWAYS_CLASS.title)}>
        {TITLES.map((title) => (
          <p
            className={cn("col-start-1 row-start-1", title !== (turn ?? "done") && "invisible")}
            key={title}
          >
            {turnWords(title)}
          </p>
        ))}
      </div>
      <PlayStageBody className={cn("flex-row", SIDEWAYS_CLASS.asked)}>
        <div className="@container-size grid flex-1 grid-rows-[minmax(0,1fr)_auto_minmax(0,1fr)] justify-items-center gap-y-1 self-stretch [--step-name-room:calc(100cqi-1rem)] [--step-name:40cqb]">
          <StepName className="row-start-2" name={string ? stringName(string.written) : ""} />
          {turn && <TurnMark turn={turn} />}
        </div>
        <span className="flex flex-1 justify-center">
          <StringToPluck
            current={current}
            names={strings.map((item) => stringName(item.written))}
            widths={stringWidths(strings.map((item) => item.midi))}
          />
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
