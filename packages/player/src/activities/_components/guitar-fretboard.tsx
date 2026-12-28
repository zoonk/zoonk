"use client";

import { SidewaysScroll } from "@zoonk/ui/components/sideways-scroll";
import { cn } from "@zoonk/ui/lib/utils";
import { X } from "lucide-react";
import { useExtracted } from "next-intl";
import { GUITAR_TUNING, type GuitarVoicing, stringNoteMidi } from "../_utils/guitar-voicing";
import { useRovingFocus } from "../_utils/use-roving-focus";
import { NoteMark, type NoteMarkKind } from "./note-mark";

export const FRETBOARD_SPAN = 4;

const STRINGS_TOP_DOWN = GUITAR_TUNING.map((_, index) => index).toReversed();

type FretboardProps = {
  /** A checked neck keeps its places' size, so a check moves nothing on it or under it. */
  disabled?: boolean;
  firstFret: number;
  isMelody?: boolean;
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
  const before = isInput ? "2.75rem" : "2rem";

  return {
    gridTemplateColumns: `1.25rem ${before} repeat(${FRETBOARD_SPAN}, minmax(2.75rem, 1fr))`,
  };
}

function OpenOrMuted({
  fret,
  isWrong = false,
}: {
  fret: number | null | undefined;
  isWrong?: boolean;
}) {
  if (fret === null) {
    return <X aria-hidden="true" className="text-muted-foreground size-3.5" />;
  }

  return fret === 0 ? (
    <span
      className={cn(
        "size-3.5 rounded-full border-2",
        isWrong ? "border-destructive bg-destructive/15" : "border-foreground",
      )}
    />
  ) : null;
}

const PLACE_CLASS =
  "focus-visible:ring-ring/50 relative flex h-11 items-center justify-center outline-none focus-visible:rounded-md focus-visible:ring-[3px] focus-visible:ring-inset enabled:cursor-pointer";

/**
 * A string's places. Pressing a fret puts a finger there and pressing the finger lifts it, which
 * leaves the string loose. At the nut, a press says whether the loose string is played.
 */
function StringPicker({
  disabled,
  firstFret,
  isMelody,
  markOf,
  nameOf,
  onChange,
  positionLabel,
  stringIndex,
  stringLabel,
  voicing,
}: Omit<FretboardProps, "label" | "stringNames"> & {
  onChange: NonNullable<FretboardProps["onChange"]>;
  stringIndex: number;
}) {
  const current = voicing[stringIndex] ?? null;
  const roving = useRovingFocus(FRETBOARD_SPAN + 1);
  const nut = current === null || isMelody ? null : 0;
  const open = stringNoteMidi(stringIndex, 0);

  function pressNut() {
    onChange(stringIndex, isMelody || current !== 0 ? 0 : null);
  }

  return (
    <div aria-label={stringLabel(stringIndex)} className="contents" role="group">
      <button
        {...roving(0)}
        aria-label={positionLabel(0, open)}
        aria-pressed={isMelody ? undefined : current === 0}
        className={cn(
          PLACE_CLASS,
          firstFret === 1 ? "border-foreground/70 border-r-4" : "border-viz-grid border-r-2",
        )}
        disabled={disabled}
        onClick={pressNut}
        type="button"
      >
        {(isMelody || current === 0 || current === null) && (
          <OpenOrMuted
            fret={isMelody ? 0 : nut}
            isWrong={current === 0 && markOf?.(stringIndex) === "wrong"}
          />
        )}
      </button>

      {frets(firstFret).map((fret, index) => {
        const midi = stringNoteMidi(stringIndex, fret);
        const isPressed = current === fret;

        return (
          <button
            {...roving(index + 1)}
            aria-label={positionLabel(fret, midi)}
            aria-pressed={isMelody ? undefined : isPressed}
            className={cn(PLACE_CLASS, "border-viz-grid border-r-2")}
            disabled={disabled}
            key={fret}
            onClick={() => onChange(stringIndex, isPressed && !isMelody ? 0 : fret)}
            type="button"
          >
            <span aria-hidden="true" className="bg-muted-foreground/50 absolute inset-x-0 h-px" />
            {isPressed && (
              <NoteMark
                className="relative"
                kind={markOf?.(stringIndex) ?? "new"}
                label={nameOf(midi)}
              />
            )}
          </button>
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
  const { firstFret, label, onChange, positionLabel, stringLabel, stringNames, voicing } = props;

  const shape = voicing.map((fret, stringIndex) =>
    [
      stringLabel(stringIndex),
      positionLabel(fret, fret === null ? null : stringNoteMidi(stringIndex, fret)),
    ].join(", "),
  );

  const board = (
    <div
      {...(!onChange && { "aria-label": shape.join("; "), role: "img" })}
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
            <StringPicker {...props} onChange={onChange} stringIndex={stringIndex} />
          ) : (
            <StringRow {...props} stringIndex={stringIndex} />
          )}
        </div>
      ))}

      <span aria-hidden="true" />
      <span aria-hidden="true" />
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
        {!props.isMelody && (
          <span className="flex items-center gap-1.5">
            <OpenOrMuted fret={null} />
            {t("Don’t play this string")}
          </span>
        )}
      </div>
    </div>
  );
}
