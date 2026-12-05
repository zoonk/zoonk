"use client";

import { RadioInput } from "@zoonk/ui/components/radio-input";
import { SidewaysScroll } from "@zoonk/ui/components/sideways-scroll";
import { cn } from "@zoonk/ui/lib/utils";
import { X } from "lucide-react";
import { useExtracted } from "next-intl";
import { useId } from "react";
import { GUITAR_TUNING, type GuitarVoicing, stringNoteMidi } from "../_utils/guitar-voicing";
import { keepArrowKeys } from "../_utils/keep-arrow-keys";
import { NoteMark, type NoteMarkKind } from "./note-mark";

export const FRETBOARD_SPAN = 4;

const STRINGS_TOP_DOWN = GUITAR_TUNING.map((_, index) => index).toReversed();

type FretboardProps = {
  /** A checked neck keeps its picker's size, so a check moves nothing on it or under it. */
  disabled?: boolean;
  firstFret: number;
  label: string;
  markOf?: (stringIndex: number) => NoteMarkKind;
  nameOf: (midi: number) => string;
  onChange?: (stringIndex: number, fret: number | null) => void;
  positionLabel: (fret: number | null, midi: number | null) => string;
  stringLabel: (stringIndex: number) => string;
  stringNames: readonly string[];
  voicing: GuitarVoicing;
};

function frets(firstFret: number): number[] {
  return Array.from({ length: FRETBOARD_SPAN }, (_, index) => firstFret + index);
}

function gridColumns(isInput: boolean): React.CSSProperties {
  const before = isInput ? "2.75rem 2.75rem" : "2rem";

  return {
    gridTemplateColumns: `1.25rem ${before} repeat(${FRETBOARD_SPAN}, minmax(2.75rem, 1fr))`,
  };
}

function OpenOrMuted({ fret }: { fret: number | null | undefined }) {
  if (fret === null) {
    return <X aria-hidden="true" className="text-muted-foreground size-3.5" />;
  }

  return fret === 0 ? <span className="border-foreground size-3.5 rounded-full border-2" /> : null;
}

function StringPicker({
  disabled,
  firstFret,
  markOf,
  name,
  nameOf,
  onChange,
  positionLabel,
  stringIndex,
  stringLabel,
  voicing,
}: Omit<FretboardProps, "label" | "stringNames"> & {
  name: string;
  onChange: NonNullable<FretboardProps["onChange"]>;
  stringIndex: number;
}) {
  const current = voicing[stringIndex] ?? null;
  const options = [null, 0, ...frets(firstFret)];

  return (
    <div
      aria-label={stringLabel(stringIndex)}
      className="contents"
      onKeyDown={keepArrowKeys}
      role="radiogroup"
      tabIndex={-1}
    >
      {options.map((fret, column) => {
        const midi = fret === null ? null : stringNoteMidi(stringIndex, fret);
        const isChecked = current === fret;

        return (
          <label
            className={cn(
              "relative flex h-11 items-center justify-center",
              !disabled && "cursor-pointer",
              column === 1 && firstFret === 1 && "border-foreground/70 border-r-4",
              column === 1 && firstFret > 1 && "border-viz-grid border-r-2",
              column > 1 && "border-viz-grid border-r-2",
              "has-focus-visible:ring-ring/50 has-focus-visible:rounded-md has-focus-visible:ring-[3px] has-focus-visible:ring-inset",
            )}
            key={fret ?? "muted"}
          >
            <RadioInput
              aria-label={positionLabel(fret, midi)}
              checked={isChecked}
              className="absolute inset-0 z-10 m-0 cursor-pointer opacity-0 disabled:cursor-default"
              disabled={disabled}
              name={name}
              onChange={() => onChange(stringIndex, fret)}
            />

            {column > 1 && (
              <span aria-hidden="true" className="bg-muted-foreground/50 absolute inset-x-0 h-px" />
            )}

            {isChecked && midi !== null && fret !== 0 && (
              <NoteMark
                className="relative"
                kind={markOf?.(stringIndex) ?? "new"}
                label={nameOf(midi)}
              />
            )}

            {column === 0 && (
              <span
                aria-hidden="true"
                className={cn(
                  "text-sm font-semibold",
                  isChecked ? "text-foreground" : "text-muted-foreground/40",
                )}
              >
                <X aria-hidden="true" className="size-3.5" />
              </span>
            )}

            {column === 1 && (
              <span
                aria-hidden="true"
                className={cn(
                  "size-3.5 rounded-full border-2",
                  isChecked ? "border-foreground bg-foreground/10" : "border-muted-foreground/30",
                )}
              />
            )}
          </label>
        );
      })}
    </div>
  );
}

function StringRow({
  firstFret,
  markOf,
  nameOf,
  stringIndex,
  voicing,
}: Pick<FretboardProps, "firstFret" | "markOf" | "nameOf" | "voicing"> & { stringIndex: number }) {
  const current = voicing[stringIndex];

  return (
    <>
      <span className="flex h-8 items-center justify-center">
        <OpenOrMuted fret={current} />
      </span>

      {frets(firstFret).map((fret, index) => (
        <span
          className={cn(
            "relative flex h-8 items-center justify-center",
            index === 0 && firstFret === 1 && "border-foreground/70 border-l-4",
            "border-viz-grid border-r-2",
          )}
          key={fret}
        >
          <span aria-hidden="true" className="bg-muted-foreground/50 absolute inset-x-0 h-px" />
          {current === fret && (
            <NoteMark
              className="relative"
              kind={markOf?.(stringIndex) ?? "new"}
              label={nameOf(stringNoteMidi(stringIndex, fret))}
            />
          )}
        </span>
      ))}
    </>
  );
}

export function GuitarFretboard(props: FretboardProps) {
  const t = useExtracted();
  const name = useId();
  const { firstFret, label, onChange, stringNames } = props;

  const board = (
    <div
      aria-hidden={onChange ? undefined : true}
      className="grid w-full min-w-max items-center select-none"
      data-slot="guitar-fretboard"
      style={gridColumns(Boolean(onChange))}
    >
      {STRINGS_TOP_DOWN.map((stringIndex) => (
        <div className="contents" key={stringIndex}>
          <span aria-hidden="true" className="text-muted-foreground text-xs font-medium">
            {stringNames[stringIndex]}
          </span>

          {onChange ? (
            <StringPicker
              {...props}
              name={`${name}-${stringIndex}`}
              onChange={onChange}
              stringIndex={stringIndex}
            />
          ) : (
            <StringRow {...props} stringIndex={stringIndex} />
          )}
        </div>
      ))}

      <span aria-hidden="true" />
      <span aria-hidden="true" />
      {onChange && <span aria-hidden="true" />}
      {frets(firstFret).map((fret) => (
        <span
          aria-hidden="true"
          className="text-muted-foreground pt-1 text-center text-xs tabular-nums"
          key={fret}
        >
          {fret}
        </span>
      ))}
    </div>
  );

  return (
    <div className="flex flex-col gap-2">
      <SidewaysScroll label={label}>{board}</SidewaysScroll>
      <div className="text-muted-foreground flex flex-wrap gap-x-4 gap-y-1 text-xs">
        <span className="flex items-center gap-1.5">
          <OpenOrMuted fret={0} />
          {t("Play without pressing a fret")}
        </span>
        <span className="flex items-center gap-1.5">
          <OpenOrMuted fret={null} />
          {t("Don't play this string")}
        </span>
      </div>
    </div>
  );
}
