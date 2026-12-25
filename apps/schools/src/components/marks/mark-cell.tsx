"use client";

import { type Cell } from "@zoonk/core/schools/marks/cell";
import { type TypedMark, readTypedMark } from "@zoonk/core/schools/marks/typed-mark";
import { findLetter } from "@zoonk/core/schools/places/level-letters";
import { type Scale } from "@zoonk/core/schools/places/place-schema";
import { useAppLocale } from "@zoonk/learn/_utils/locale";
import { cn } from "@zoonk/ui/lib/utils";
import { CircleAlertIcon, ClockIcon, InboxIcon } from "lucide-react";
import { useExtracted } from "next-intl";
import { useState } from "react";
import { useMarkText } from "./mark-text";

const EXCUSED = "–";

/** Inside the cell and out of the keyboard's way: what an empty mark is waiting for. */
function EmptyMark({ cell: { isAsked, state } }: { cell: Cell }) {
  if (state === "toCheck") {
    return <InboxIcon aria-hidden="true" className="size-4" />;
  }

  if (state !== "missing") {
    return null;
  }

  return isAsked ? (
    <ClockIcon aria-hidden="true" className="text-muted-foreground size-4" />
  ) : (
    <CircleAlertIcon aria-hidden="true" className="text-warning size-4" />
  );
}

function useStateWords(): (cell: Cell) => string | null {
  const t = useExtracted();

  return ({ isAsked, state }) =>
    ({
      excused: t({ description: "A mark this student doesn't owe.", message: "Doesn’t count" }),
      given: null,
      missing: isAsked
        ? t({ description: "The student was asked to hand it in.", message: "Asked for" })
        : t({ description: "A mark a student still owes.", message: "Still missing" }),
      notOwed: null,
      notYet: null,
      toCheck: t({
        description: "A student handed in work that waits for its mark.",
        message: "Handed in, not graded yet",
      }),
    })[state];
}

const FRAME = "relative flex h-11 items-center justify-end";

/** One mark nobody can change here, or the button that opens why somebody above may. */
export function ShownMark({
  cell,
  hasLetters = false,
  label,
  onOpen,
  scale,
}: {
  cell: Cell;
  /** Shows a level by its letter, which a screen reader hears as its word. */
  hasLetters?: boolean;
  label: string;
  onOpen?: () => void;
  scale: Scale | null;
}) {
  const words = useStateWords();
  const toText = useMarkText();
  const text = cell.state === "excused" ? EXCUSED : toText(scale, cell.value);
  const said = words(cell);
  const locale = useAppLocale();
  const letter = hasLetters && findLetter({ language: locale, scale, value: cell.value })?.letter;

  const inside = (
    <>
      {letter ? (
        <>
          <span aria-hidden="true">{letter}</span>
          <span className="sr-only">{text}</span>
        </>
      ) : (
        <span className="font-mono tabular-nums">{text}</span>
      )}
      <EmptyMark cell={cell} />
      {said && <span className="sr-only">{said}</span>}
    </>
  );

  return onOpen ? (
    <button
      aria-haspopup="dialog"
      aria-label={[label, text, said].filter(Boolean).join(", ")}
      className={cn(
        FRAME,
        "hover:bg-muted focus-visible:ring-ring/50 w-full rounded-md px-2 outline-none focus-visible:ring-[3px]",
      )}
      onClick={onOpen}
      type="button"
    >
      {inside}
    </button>
  ) : (
    <span className={cn(FRAME, "px-2")}>{inside}</span>
  );
}

const FIELD =
  "text-field md:text-compact hover:bg-muted focus:bg-background focus-visible:ring-ring/50 aria-invalid:ring-destructive/40 h-11 w-full rounded-md px-2 text-right outline-none focus-visible:ring-[3px] aria-invalid:ring-2";

/** A mark nobody typed yet shows where to. One that's typed, or that somebody owes, already says enough. */
function getGround({ state }: Cell): string {
  return state === "notYet" ? "bg-muted/60" : "bg-transparent";
}

export type CellMove = "down" | "left" | "right" | "up";

const MOVES: Partial<Record<string, CellMove>> = {
  ArrowDown: "down",
  ArrowLeft: "left",
  ArrowRight: "right",
  ArrowUp: "up",
  Enter: "down",
};

/** ← and → move inside what's being typed, and to the next mark only from its ends. */
function isAtEnd(field: HTMLInputElement, move: CellMove): boolean {
  if (field.selectionStart !== field.selectionEnd) {
    return true;
  }

  return move === "left" ? field.selectionStart === 0 : field.selectionStart === field.value.length;
}

type CellProps = {
  cell: Cell;
  /** Shows a level by its letter, as in a habit of work's narrow column. */
  hasLetters?: boolean;
  isFailed: boolean;
  label: string;
  /** Its place in the table, for the keys that move between marks. */
  name: string;
  /** Left out where there is one column alone. */
  onMove?: (move: CellMove) => void;
  onPaste?: (text: string) => void;
  onType: (typed: TypedMark) => void;
  scale: Scale;
};

function NumberCell({ cell, isFailed, label, name, onMove, onPaste, onType, scale }: CellProps) {
  const words = useStateWords();
  const toText = useMarkText();
  const shown = cell.state === "excused" ? EXCUSED : toText(scale, cell.value);
  const [text, setText] = useState<string | null>(null);
  const read = text === null ? null : readTypedMark({ scale, text });
  const isWrong = text !== null && read === null;

  const commit = () => {
    if (text === null || isWrong) {
      return;
    }

    if (read && text.trim() !== shown) {
      onType(read);
    }

    setText(null);
  };

  return (
    <>
      <input
        aria-invalid={isWrong || isFailed || undefined}
        aria-label={[label, words(cell)].filter(Boolean).join(", ")}
        autoComplete="off"
        className={cn(FIELD, getGround(cell), "font-mono tabular-nums")}
        data-cell={name}
        enterKeyHint="next"
        inputMode="decimal"
        onBlur={commit}
        onChange={(event) => setText(event.target.value)}
        onFocus={(event) => event.target.select()}
        onKeyDown={(event) => {
          const move = MOVES[event.key];

          if (event.key === "Escape") {
            setText(null);
          } else if (
            move &&
            !event.nativeEvent.isComposing &&
            (move === "up" || move === "down" || isAtEnd(event.currentTarget, move))
          ) {
            event.preventDefault();
            const field = event.currentTarget;
            onMove?.(move);

            // Leaving the box already saved it, so only the last one, with nowhere to go, saves here.
            if (field === document.activeElement) {
              commit();
            }
          }
        }}
        onPaste={(event) => {
          const pasted = event.clipboardData.getData("text");

          if (onPaste && /[\t\n]/u.test(pasted.trim())) {
            event.preventDefault();
            setText(null);
            onPaste(pasted);
          }
        }}
        value={text ?? shown}
      />
      {text === null && (
        <span className="pointer-events-none absolute inset-e-2">
          <EmptyMark cell={cell} />
        </span>
      )}
    </>
  );
}

function LevelCell({
  cell,
  hasLetters,
  isFailed,
  label,
  name,
  onType,
  scale,
}: CellProps & { scale: Extract<Scale, { kind: "levels" }> }) {
  const t = useExtracted();
  const locale = useAppLocale();
  const words = useStateWords();
  const letter = hasLetters && findLetter({ language: locale, scale, value: cell.value })?.letter;

  return (
    <>
      <select
        aria-invalid={isFailed || undefined}
        aria-label={[label, words(cell)].filter(Boolean).join(", ")}
        className={cn(
          FIELD,
          getGround(cell),
          "appearance-none text-ellipsis",
          // The letter is drawn over it. Its options still say the words, and so does a screen reader.
          letter && "[&>option]:text-foreground text-transparent",
        )}
        data-cell={name}
        onChange={({ target: { value } }) => {
          if (value === "" || value === EXCUSED) {
            onType({ is: value === "" ? "blank" : "excused" });
          } else {
            onType({ is: "mark", value });
          }
        }}
        value={cell.state === "excused" ? EXCUSED : (cell.value ?? "")}
      >
        <option value="" />
        {scale.levels.toReversed().map((level) => (
          <option key={level.key} value={level.key}>
            {level.label[locale] ?? Object.values(level.label)[0]}
          </option>
        ))}
        <option value={EXCUSED}>
          {t({ description: "A mark this student doesn't owe.", message: "Doesn’t count" })}
        </option>
      </select>
      <span className="pointer-events-none absolute inset-e-2">
        {letter ? <span aria-hidden="true">{letter}</span> : <EmptyMark cell={cell} />}
      </span>
    </>
  );
}

/** One mark to type. Enter goes down the class, the arrows go anywhere, and a pasted column fills from here. */
export function MarkCell(props: Omit<CellProps, "scale"> & { scale: Scale }) {
  const { scale } = props;

  return (
    <span className={FRAME}>
      {scale.kind === "levels" ? <LevelCell {...props} scale={scale} /> : <NumberCell {...props} />}
    </span>
  );
}
