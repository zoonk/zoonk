"use client";

import { FeedbackLine } from "@zoonk/learn/_components/feedback-line";
import { cn } from "@zoonk/ui/lib/utils";
import { useExtracted } from "next-intl";
import {
  ACTIVITY_BOX_CLASS,
  ACTIVITY_HELD_CLASS,
  ACTIVITY_LINE_CLASS,
} from "../_components/activity-canvas";
import { ACTIVITY_COLOR } from "../_utils/activity-colors";
import { type GridCell, type GridFill, sameCell } from "./grid-model";
import { CellValue, GridHeader, type GridTraits, Trait } from "./grid-parts";

type GridChecked = { counted: ReadonlySet<number>; expected: readonly string[] };

const ROOMY_COLUMNS = 3;

/** A square's box, the same filled, picked or checked, so its height never changes with its state. */
function cellClass(isCompact: boolean) {
  return cn(
    ACTIVITY_BOX_CLASS,
    "flex flex-col items-center justify-center gap-0.5 px-1",
    isCompact ? "min-h-11 rounded-lg py-1" : "min-h-18 py-2",
  );
}

/** A line's height in a square, with nothing on it. */
function BlankLine({ className }: { className: string }) {
  return (
    <span aria-hidden="true" className={cn("invisible", className)}>
      {"\u00A0"}
    </span>
  );
}

/**
 * A wrong square's answer, struck under the right one. Every square of a grid the learner fills
 * holds its line from the start (`answer` null), so a miss moves nothing at any text size.
 */
function MissedAnswer({ answer }: { answer: string | null }) {
  if (answer === null) {
    return <BlankLine className="text-xs" />;
  }

  return (
    <span className="text-destructive-text text-xs line-through">
      <FeedbackLine kind="yourAnswer">{answer}</FeedbackLine>
    </span>
  );
}

function CheckedCell({
  counted,
  expected,
  holdsMiss,
  isAllele,
  isCompact,
  learner,
  traits,
}: {
  counted: boolean;
  expected: string;
  holdsMiss: boolean;
  isAllele: boolean;
  isCompact: boolean;
  learner: string | null;
  traits: GridTraits;
}) {
  const isWrong = learner !== null && !sameCell(learner, expected);

  return (
    <div
      className={cn(
        cellClass(isCompact),
        learner !== null && !isWrong && "border-success/60",
        isWrong && "border-destructive/60 bg-destructive/5",
        counted && ACTIVITY_COLOR.right.soft,
      )}
      data-slot="grid-square"
    >
      <CellValue
        className={isCompact ? "text-sm" : "text-lg"}
        isAllele={isAllele}
        value={expected}
      />
      <Trait traits={traits} value={expected} />

      {(isWrong || holdsMiss) && <MissedAnswer answer={isWrong ? learner : null} />}
    </div>
  );
}

function CellButton({
  cell,
  isActive,
  isAllele,
  isCompact,
  number,
  onSelect,
  traits,
  value,
}: {
  cell: GridCell;
  isActive: boolean;
  isAllele: boolean;
  isCompact: boolean;
  number: number;
  onSelect: () => void;
  traits: GridTraits;
  value: string | null;
}) {
  const t = useExtracted();
  const place = { column: cell.column, number: String(number), row: cell.row };

  return (
    <button
      aria-label={value ? undefined : t("Square {number}, {row} and {column}: empty", place)}
      aria-pressed={isActive}
      className={cn(
        cellClass(isCompact),
        "focus-visible:ring-ring/50 hover:bg-accent outline-none select-none focus-visible:ring-[3px] motion-safe:transition-[border-color,box-shadow]",
        ACTIVITY_HELD_CLASS,
        !value && !isActive && "border-dashed",
        isActive && cn(ACTIVITY_LINE_CLASS.active, "bg-viz-accent-soft"),
      )}
      data-slot="grid-square"
      onClick={onSelect}
      type="button"
    >
      {value ? (
        <>
          <span className="sr-only">{t("Square {number}, {row} and {column}:", place)}</span>
          <CellValue
            className={isCompact ? "text-sm" : "text-lg"}
            isAllele={isAllele}
            value={value}
          />
          <Trait traits={traits} value={value} />
        </>
      ) : (
        <>
          {/* An empty square holds a filled one's lines, so filling or checking it moves nothing. */}
          <BlankLine className={isCompact ? "text-sm" : "text-lg"} />
          {traits && <BlankLine className="text-xs" />}
        </>
      )}

      <MissedAnswer answer={null} />
    </button>
  );
}

export function GridBoard({
  activeCell,
  cells,
  checked,
  columnLabel,
  fill,
  holdsMiss,
  isAllele,
  onSelectCell,
  rowLabel,
  traits,
}: {
  activeCell: number | null;
  cells: readonly GridCell[];
  checked: GridChecked | null;
  columnLabel: string;
  fill: GridFill;
  holdsMiss: boolean;
  isAllele: boolean;
  onSelectCell: ((index: number) => void) | null;
  rowLabel: string;
  traits: GridTraits;
}) {
  const active = activeCell === null ? null : cells[activeCell];
  const columns = cells.filter((cell) => cell.rowIndex === 0);
  const isCompact = columns.length > ROOMY_COLUMNS;
  const cellWidth = traits ? "5.5rem" : "3rem";

  return (
    <div
      className="grid gap-2 overflow-x-auto p-0.5"
      style={{
        gridTemplateColumns: `minmax(min-content,1fr) repeat(${columns.length}, minmax(${isCompact ? "2rem" : cellWidth},1fr))`,
      }}
    >
      <span aria-hidden="true" />
      <p
        className="text-muted-foreground self-end text-center text-xs"
        style={{ gridColumn: `span ${columns.length}` }}
      >
        {columnLabel}
      </p>

      <p className="text-muted-foreground self-center text-center text-xs leading-tight text-balance">
        {rowLabel}
      </p>

      {columns.map((cell) => (
        <GridHeader
          isAllele={isAllele}
          isCompact={isCompact}
          isLit={active?.columnIndex === cell.columnIndex}
          key={`column-${cell.columnIndex}`}
          value={cell.column}
        />
      ))}

      {cells.map((cell, index) => (
        <div className="contents" key={`${cell.rowIndex}-${cell.columnIndex}`}>
          {cell.columnIndex === 0 && (
            <GridHeader
              isAllele={isAllele}
              isCompact={isCompact}
              isLit={active?.rowIndex === cell.rowIndex}
              value={cell.row}
            />
          )}

          {checked || !onSelectCell ? (
            <CheckedCell
              counted={checked?.counted.has(index) ?? false}
              expected={checked?.expected[index] ?? fill[index] ?? ""}
              holdsMiss={holdsMiss}
              isAllele={isAllele}
              isCompact={isCompact}
              learner={checked ? (fill[index] ?? null) : null}
              traits={traits}
            />
          ) : (
            <CellButton
              cell={cell}
              isActive={activeCell === index}
              isAllele={isAllele}
              isCompact={isCompact}
              number={index + 1}
              onSelect={() => onSelectCell(index)}
              traits={traits}
              value={fill[index] ?? null}
            />
          )}
        </div>
      ))}
    </div>
  );
}
