"use client";

import { listLetters } from "@zoonk/core/schools/places/level-letters";
import { useAppLocale } from "@zoonk/learn/_utils/locale";
import { useFormatNumber } from "@zoonk/learn/_utils/use-format-number";
import { cn } from "@zoonk/ui/lib/utils";
import { type GradingScale, type LevelScale, type NumberScale } from "./grading-view";

const LIGHTEST = 14;
const DARKEST = 92;
/** From here on, a dark screen's band is light enough that its letter has to be dark. */
const TURNS_LIGHT = 60;
/** A narrow band still has room for its letter. */
const NARROWEST = 0.12;

type Part = { from: string; key: string; label: string; width: number };

/** The bands from the lowest to the highest mark, each as wide as the marks it takes. */
function listBands({
  format,
  scale,
}: {
  format: (value: number) => string;
  scale: NumberScale;
}): Part[] {
  const { bands = [], better, max, min } = scale;
  const size = max - min;
  // The first band is the best one, so the lowest marks are last on a scale where higher is better.
  const ordered = better === "higher" ? bands.toReversed() : bands;

  return ordered.map(({ from, label }, index) => {
    const next = ordered[index + 1]?.from;
    const previous = ordered[index - 1]?.from;

    const [start, end] =
      better === "higher"
        ? [from, next ?? max]
        : [previous ?? min, index === ordered.length - 1 ? max : from];

    return {
      from: format(start),
      key: label,
      label,
      width: Math.max(NARROWEST, (end - start) / size),
    };
  });
}

function PlainScale({ format, scale }: { format: (value: number) => string; scale: NumberScale }) {
  const { better, max, min, pass } = scale;
  const share = pass === undefined ? null : (pass - min) / (max - min);

  return (
    <div className="flex flex-col gap-2">
      <span
        aria-hidden="true"
        className="relative h-14 overflow-hidden rounded-lg"
        style={{
          background: `linear-gradient(${better === "higher" ? "to right" : "to left"}, color-mix(in oklab, var(--success) ${LIGHTEST}%, var(--background)), color-mix(in oklab, var(--success) ${DARKEST}%, var(--background)))`,
        }}
      >
        {share !== null && (
          <span
            className="bg-foreground absolute inset-y-0 w-0.5"
            style={{ insetInlineStart: `${share * 100}%` }}
          />
        )}
      </span>
      <span className="text-muted-foreground relative flex h-4 justify-between font-mono text-xs tabular-nums">
        <span>{format(min)}</span>
        {share !== null && pass !== undefined && share > 0 && share < 1 && (
          <span
            className="text-foreground absolute -translate-x-1/2 font-medium rtl:translate-x-1/2"
            style={{ insetInlineStart: `${share * 100}%` }}
          >
            {format(pass)}
          </span>
        )}
        <span>{format(max)}</span>
      </span>
    </div>
  );
}

function Parts({
  isUnderWords = false,
  parts,
}: {
  /** What's under each is what its letter stands for, and not a mark. */
  isUnderWords?: boolean;
  parts: readonly Part[];
}) {
  const step = parts.length > 1 ? (DARKEST - LIGHTEST) / (parts.length - 1) : 0;

  return (
    <div className="flex gap-1">
      {parts.map(({ from, key, label, width }, index) => {
        const fill = LIGHTEST + step * index;

        return (
          <span
            className="flex min-w-0 basis-0 flex-col gap-2"
            key={key}
            style={{ flexGrow: width }}
          >
            <span
              className={cn(
                "flex h-14 min-w-0 items-center justify-center rounded-lg px-1 text-center text-sm leading-tight font-semibold text-balance wrap-anywhere hyphens-auto max-sm:text-xs",
                fill > TURNS_LIGHT && "dark:text-background",
              )}
              style={{
                background: `color-mix(in oklab, var(--success) ${fill}%, var(--background))`,
              }}
            >
              {label}
            </span>
            {from && (
              <span
                className={cn(
                  "text-muted-foreground text-xs",
                  isUnderWords
                    ? "text-center text-balance wrap-anywhere hyphens-auto"
                    : "font-mono tabular-nums",
                )}
              >
                {from}
              </span>
            )}
          </span>
        );
      })}
    </div>
  );
}

/** The levels of a habit of work: the letter a report prints, and its word under it. */
export function LetterBar({ levels }: { levels: LevelScale["levels"] }) {
  const locale = useAppLocale();

  const letters = listLetters({
    language: locale,
    scale: { key: "habits", kind: "levels", levels },
  });

  return (
    <Parts
      isUnderWords
      parts={letters
        .toReversed()
        .map(({ key, letter, word }) => ({
          from: letter === word ? "" : word,
          key,
          label: letter,
          width: 1,
        }))}
    />
  );
}

/** How marks are given, drawn: letters over the marks they take, words in order, or a line with its pass mark. */
export function ScaleBar({ scale }: { scale: GradingScale }) {
  const locale = useAppLocale();
  const format = useFormatNumber();

  if (scale.kind === "comment") {
    return null;
  }

  if (scale.kind === "levels") {
    return (
      <Parts
        parts={scale.levels.map(({ key, label }) => ({
          from: "",
          key,
          label: label[locale] ?? Object.values(label)[0] ?? "",
          width: 1,
        }))}
      />
    );
  }

  return scale.bands && scale.bands.length > 0 ? (
    <Parts parts={listBands({ format, scale })} />
  ) : (
    <PlainScale format={format} scale={scale} />
  );
}
