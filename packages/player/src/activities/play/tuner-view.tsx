"use client";

import { type PlayDrawing } from "@zoonk/core/library/instruments/play-position-contract";
import { cn } from "@zoonk/ui/lib/utils";
import { ArrowDownIcon, ArrowUpIcon, CheckIcon } from "lucide-react";
import { useExtracted } from "next-intl";
import { useStringName } from "../_utils/use-music-labels";
import { PlayStageBody, PlayStageFrame } from "./play-stage";
import { StepName } from "./step-name";
import { type TuningView } from "./tuning";

const WIDEST_CENTS = 120;
const HALF = 50;

function placeOf(cents: number): number {
  return HALF + (Math.max(-WIDEST_CENTS, Math.min(WIDEST_CENTS, cents)) / WIDEST_CENTS) * HALF;
}

const DIRECTION_CLASS = "size-[min(36cqi,30cqb,16rem)]";
const DIRECTION_STROKE = 2.5;

const STRINGS_BOX = 100;
const STRING_WIDTH = { current: 9, other: 3 };

/** The strings as they lie on the neck, the one to pluck standing out. */
function StringToPluck({ count, current }: { count: number; current: number }) {
  const gap = STRINGS_BOX / count;

  return (
    <svg
      aria-hidden="true"
      className={DIRECTION_CLASS}
      viewBox={`0 0 ${STRINGS_BOX} ${STRINGS_BOX}`}
    >
      {Array.from({ length: count }, (_, string) => {
        const y = STRINGS_BOX - gap * (string + 1 / 2);
        const isCurrent = string === current;

        return (
          <line
            className={isCurrent ? "stroke-foreground" : "stroke-foreground/25"}
            key={string}
            strokeLinecap="round"
            strokeWidth={isCurrent ? STRING_WIDTH.current : STRING_WIDTH.other}
            x1={STRING_WIDTH.current}
            x2={STRINGS_BOX - STRING_WIDTH.current}
            y1={y}
            y2={y}
          />
        );
      })}
    </svg>
  );
}

/** Which way the sound must go: higher, lower, or nowhere. */
function Direction({ cents, toleranceCents }: { cents: number; toleranceCents: number }) {
  if (Math.abs(cents) <= toleranceCents) {
    return (
      <CheckIcon
        aria-hidden="true"
        className={cn(DIRECTION_CLASS, "text-success-text")}
        strokeWidth={DIRECTION_STROKE}
      />
    );
  }

  const Arrow = cents < 0 ? ArrowUpIcon : ArrowDownIcon;
  return <Arrow aria-hidden="true" className={DIRECTION_CLASS} strokeWidth={DIRECTION_STROKE} />;
}

/** One string at a time: which way its sound must go, and how near it is. */
export function TunerView({
  strings,
  tuning,
}: {
  strings: Extract<PlayDrawing, { strings: unknown }>["strings"];
  tuning: TuningView;
}) {
  const t = useExtracted();
  const stringName = useStringName();
  const { cents, current, toleranceCents, tuned } = tuning;
  const string = strings[current];
  const zone = placeOf(toleranceCents) - placeOf(-toleranceCents);

  return (
    <PlayStageFrame>
      <p className="text-title text-center">{t("Tune each string")}</p>
      <PlayStageBody className="flex-row">
        <StepName className="flex-1" name={string ? stringName(string.written) : ""} />
        <span className="flex flex-1 justify-center">
          {cents === null ? (
            <StringToPluck count={strings.length} current={current} />
          ) : (
            <Direction cents={cents} toleranceCents={toleranceCents} />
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
                index === current && "bg-foreground text-background",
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
