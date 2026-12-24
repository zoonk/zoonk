import { SURFACE_CLASS } from "@zoonk/learn/_components/surface";
import { LessonRichText } from "@zoonk/learn/rich-text/lesson-rich-text";
import { cn } from "@zoonk/ui/lib/utils";
import {
  type BlockOf,
  NUDGE_CLASS,
  TAPPABLE_CLASS,
  type Tappable,
  WRONG_CLASS,
  shownState,
} from "./guide-block";
import { Room } from "./room";

type Table = BlockOf<"table">;
type Column = Table["columns"][number];
type Cell = Table["rows"][number][number];

const CELL_CLASS = {
  dim: "opacity-50",
  done: "bg-viz-accent-soft text-viz-accent-text font-medium",
  now: "ring-viz-accent ring-[1.5px] ring-inset",
  plain: "",
  wrong: WRONG_CLASS,
} as const;

/** More columns than this need smaller words to fit a phone. */
const ROOMY_COLUMNS = 3;

function Words({ isCode, text }: { isCode: boolean; text: string }) {
  return isCode ? text : <LessonRichText text={text} />;
}

function TableColumn({
  cells,
  column,
  isCode,
  isFirst,
  laterText,
  taps,
}: {
  cells: Cell[];
  column: Column;
  isCode: boolean;
  isFirst: boolean;
  laterText: (cellId: string) => string[];
  taps: Tappable;
}) {
  const canTap = taps.canTap(column.id);
  const state = shownState(column.id, column.state, taps);
  const isNumber = cells.length > 0 && cells.every((cell) => cell.isNumber);

  const className = cn(
    "row-span-full grid grid-rows-subgrid",
    isNumber && !isFirst ? "text-end" : "text-start",
    CELL_CLASS[state],
    canTap && TAPPABLE_CLASS,
    canTap && taps.isNudged && NUDGE_CLASS,
  );

  const content = (
    <>
      <span
        className={cn(
          "flex flex-col justify-end px-2.5 py-2.5 leading-tight font-semibold wrap-break-word sm:px-3.5",
          state === "plain" && "bg-muted",
          isCode && "font-mono text-xs font-normal",
          state !== "done" && isCode && "text-muted-foreground",
        )}
      >
        <Words isCode={isCode} text={column.text} />
      </span>
      {cells.map((cell) => {
        const cellState = shownState(cell.id, cell.state, taps);

        return (
          <span className="grid border-t p-1" key={cell.id}>
            <span
              className={cn(
                "min-h-9 rounded-md px-1.5 py-2 leading-tight wrap-break-word tabular-nums sm:px-2.5",
                (cell.text || cellState === "now") && CELL_CLASS[cellState],
              )}
              data-state={cellState}
            >
              <Room
                className="grid-cols-[minmax(min-content,1fr)] *:min-w-auto"
                others={laterText(cell.id).map((text) => (
                  <Words isCode={isCode} key={text} text={text} />
                ))}
              >
                {cell.text !== null && <Words isCode={isCode} text={cell.text} />}
              </Room>
            </span>
          </span>
        );
      })}
    </>
  );

  return canTap ? (
    <button
      aria-label={column.text}
      className={className}
      onClick={() => taps.onTap(column.id)}
      type="button"
    >
      {content}
    </button>
  ) : (
    <div className={className}>{content}</div>
  );
}

/** A small table, drawn by column so a whole column can be the thing to press. */
export function TableBlock({
  block,
  later,
  taps,
}: {
  block: Table;
  later: readonly Table[];
  taps: Tappable;
}) {
  const { columns, id, isCode, rows, title } = block;
  const canTap = taps.canTap(id);
  const state = shownState(id, block.state, taps);
  const Frame = canTap ? "button" : "div";
  const laterCells = later.flatMap((table) => table.rows.flat());

  const laterText = (cellId: string) => [
    ...new Set(laterCells.flatMap((cell) => (cell.id === cellId ? (cell.text ?? []) : []))),
  ];

  return (
    <Frame
      className={cn(
        SURFACE_CLASS,
        "block w-full overflow-x-auto overflow-y-hidden text-start",
        isCode || columns.length > ROOMY_COLUMNS ? "text-sm" : "text-base",
        state === "wrong" && WRONG_CLASS,
        state === "done" && "ring-viz-accent ring-[1.5px]",
        canTap && TAPPABLE_CLASS,
        canTap && "rounded-xl",
        canTap && taps.isNudged && NUDGE_CLASS,
      )}
      data-slot="guide-table"
      translate={isCode ? "no" : undefined}
      {...(canTap && { onClick: () => taps.onTap(id), type: "button" as const })}
    >
      {title && (
        <span className="bg-muted sticky inset-s-0 block px-2.5 pt-2.5 text-sm font-semibold sm:px-3.5">
          <Words isCode={isCode} text={title} />
        </span>
      )}
      <span
        className="grid"
        style={{
          gridTemplateColumns: `repeat(${columns.length}, minmax(min-content, 1fr))`,
          gridTemplateRows: `repeat(${rows.length + 1}, auto)`,
        }}
      >
        {columns.map((column, index) => (
          <TableColumn
            cells={rows.flatMap((cells) => cells[index] ?? [])}
            column={column}
            isCode={isCode}
            isFirst={index === 0}
            key={column.id}
            laterText={laterText}
            taps={taps}
          />
        ))}
      </span>
    </Frame>
  );
}
