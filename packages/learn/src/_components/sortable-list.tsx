"use client";

import { type DraggableAttributes, type DraggableSyntheticListeners } from "@dnd-kit/core";
import { Button } from "@zoonk/ui/components/button";
import { useIsMounted } from "@zoonk/ui/hooks/use-is-mounted";
import { createOnDemand } from "@zoonk/ui/lib/on-demand";
import { cn } from "@zoonk/ui/lib/utils";
import { GripVertical } from "lucide-react";
import { createContext, use, useCallback, useEffect, useRef } from "react";
import { focusWhenLost } from "../_utils/is-focus-lost";
import { SpokenMath } from "../rich-text/spoken-math";
import { PressMovesProvider, PressedRow, usePressMoves } from "./pressed-row";

export type SortableItem = { id: string; label: string };

/**
 * The rows draw the same without the drag code, so it loads once the page is up instead of with it,
 * and the server's rows hydrate as they are.
 */
const sortableDrag = createOnDemand(() => import("./sortable-list-drag"));

/** A load that failed is asked for again. */
function loadDrag() {
  void sortableDrag.load();
}

/** Asks for the drag code at a run's start, so a question to put in order later finds it here. */
export function usePreloadSorting(questions: readonly { format: string }[]) {
  const sorts = questions.some(({ format }) => format === "order");

  useEffect(() => {
    if (sorts) {
      loadDrag();
    }
  }, [sorts]);
}

const ROW_CLASS = "bg-background rounded-xl border";
const ROW_FACE_CLASS = "flex min-h-11 w-full items-start gap-3 rounded-xl px-3 py-2 text-left";

function RowLead({ children }: { children: React.ReactNode }) {
  return <span className="flex h-8 w-4 flex-none items-center justify-center">{children}</span>;
}

/**
 * A row of the list once it can't be moved, the same size as when it could: `lead` takes the
 * handle's place, for the mark a check gives the row.
 */
export function SortedRow({
  children,
  className,
  lead,
  ...props
}: React.ComponentProps<"li"> & { lead: React.ReactNode }) {
  return (
    <li className={cn(ROW_CLASS, className)} {...props}>
      <div className={ROW_FACE_CLASS}>
        <RowLead>{lead}</RowLead>
        <SpokenMath>{children}</SpokenMath>
      </div>
    </li>
  );
}

export type RowDrag = {
  attributes: DraggableAttributes | { "aria-pressed": boolean };
  isDragging: boolean;
  listeners: DraggableSyntheticListeners;
  setNodeRef?: (node: HTMLElement | null) => void;
  style?: React.CSSProperties;
};

export function SortableRow({
  children,
  drag,
  id,
}: {
  children: React.ReactNode;
  drag?: RowDrag;
  id: string;
}) {
  return (
    <li
      className={cn(ROW_CLASS, drag?.isDragging && "relative z-10 shadow-md")}
      data-slides={id}
      ref={drag?.setNodeRef}
      style={drag?.style}
    >
      <button
        {...drag?.attributes}
        {...drag?.listeners}
        className={cn(
          ROW_FACE_CLASS,
          "focus-visible:ring-ring/50 hover:bg-accent cursor-grab touch-none outline-none select-none focus-visible:ring-[3px] active:cursor-grabbing",
        )}
        type="button"
      >
        <RowLead>
          <GripVertical aria-hidden="true" className="text-muted-foreground size-4" />
        </RowLead>
        <SpokenMath>{children}</SpokenMath>
      </button>
    </li>
  );
}

const RowDragContext = createContext<RowDrag | null>(null);

const TILE_LISTENERS: ReadonlySet<string> = new Set(["onPointerDown", "onTouchStart"]);

/**
 * What a tile of a `strip` spreads on its own button: a mouse and a finger drag it, and a press is
 * still the button's. A keyboard moves it another way, which its owner gives.
 */
export function useTileDrag() {
  const drag = use(RowDragContext);

  const listeners = Object.entries(drag?.listeners ?? {}).filter(([name]) =>
    TILE_LISTENERS.has(name),
  );

  return { isDragging: drag?.isDragging ?? false, listeners: Object.fromEntries(listeners) };
}

/** A row that's moved by something in it, which reads how from the context. */
function HeldRow({
  children,
  className,
  drag,
  id,
}: React.ComponentProps<typeof SortableRow> & { className: string | false | undefined }) {
  return (
    <li className={cn(className)} data-slides={id} ref={drag?.setNodeRef} style={drag?.style}>
      <RowDragContext value={drag ?? null}>{children}</RowDragContext>
    </li>
  );
}

function TileRow(props: React.ComponentProps<typeof SortableRow>) {
  return (
    <HeldRow {...props} className={cn("shrink-0", props.drag?.isDragging && "relative z-10")} />
  );
}

/** Drawn a little past the row, whose grip hangs over its edge. */
const LIFTED_ROW_CLASS =
  "before:bg-background relative isolate z-10 before:absolute before:-inset-x-3 before:inset-y-0 before:-z-10 before:rounded-xl before:shadow-md";

/** A row with controls of its own, which moves by the `SortableGrip` it holds. */
function GripRow(props: React.ComponentProps<typeof SortableRow>) {
  return <HeldRow {...props} className={props.drag?.isDragging && LIFTED_ROW_CLASS} />;
}

/** What a row is dragged by, first in it. */
export function SortableGrip({ label }: { label: string }) {
  const drag = use(RowDragContext);

  return (
    <Button
      {...drag?.attributes}
      {...drag?.listeners}
      aria-label={label}
      className="text-muted-foreground shrink-0 cursor-grab touch-none active:cursor-grabbing"
      edge="start"
      size="icon"
      variant="ghost"
    >
      <GripVertical aria-hidden="true" />
    </Button>
  );
}

/**
 * `cards` are pressed anywhere to move; `rows` are a `ListGroup`'s, each with its own grip; `strip`
 * is one line of tiles, each a button that spreads `useTileDrag`.
 */
const VARIANTS = {
  cards: { className: "flex flex-col gap-2", row: SortableRow },
  rows: { className: undefined, row: GripRow },
  strip: { className: "flex w-max gap-2", row: TileRow },
};

export type SortableListProps = {
  items: readonly SortableItem[];
  label: string;
  onReorder: (ids: string[]) => void;
  ref?: React.Ref<HTMLOListElement>;
  renderItem: (item: SortableItem, index: number) => React.ReactNode;
  variant?: keyof typeof VARIANTS;
};

export function SortableRows({
  items,
  label,
  ref,
  renderItem,
  variant = "cards",
  wrap: Wrap,
}: Omit<SortableListProps, "onReorder"> & {
  /** Draws a row that can be dragged, around the variant's own. */
  wrap?: React.ComponentType<
    React.ComponentProps<typeof SortableRow> & { row: typeof SortableRow }
  >;
}) {
  const { className, row: Row } = VARIANTS[variant];

  return (
    <ol aria-label={label} className={className} data-slot="activity-sortable-list" ref={ref}>
      {items.map((item, index) => {
        const row = { children: renderItem(item, index), id: item.id };
        return Wrap ? <Wrap key={item.id} {...row} row={Row} /> : <Row key={item.id} {...row} />;
      })}
    </ol>
  );
}

const CONTROLS = "button, input, textarea, select";

function hasCaret(element: Element | null | undefined) {
  return element instanceof HTMLInputElement || element instanceof HTMLTextAreaElement;
}

/**
 * Goes on what holds the rows: the drag code replaces every one, the one in focus included, with the
 * field someone is typing in and where they are in it.
 */
export function useKeptRow() {
  const kept = useRef<{ caret: [number, number] | null; index: number } | null>(null);

  return useCallback((rows: HTMLElement | null) => {
    if (!rows) {
      return;
    }

    if (kept.current) {
      const { caret, index } = kept.current;
      const control = rows.querySelectorAll<HTMLElement>(CONTROLS)[index] ?? null;
      focusWhenLost(control);

      if (caret && hasCaret(control) && control === document.activeElement) {
        control.setSelectionRange(...caret);
      }
    }

    return () => {
      const active = document.activeElement;
      const index = active ? [...rows.querySelectorAll(CONTROLS)].indexOf(active) : -1;

      const caret =
        hasCaret(active) && active.selectionStart !== null && active.selectionEnd !== null
          ? ([active.selectionStart, active.selectionEnd] satisfies [number, number])
          : null;

      kept.current = index === -1 ? null : { caret, index };
    };
  }, []);
}

export function SortableList(props: Omit<SortableListProps, "ref">) {
  const { items, onReorder, ...rest } = props;
  const DraggableList = sortableDrag.useModule({ enabled: useIsMounted() })?.DraggableList;
  const keepRow = useKeptRow();
  const moves = usePressMoves({ ids: items.map(({ id }) => id), onReorder });

  // A row picked up before the drag code came is put down first.
  if (DraggableList && moves.heldId === null) {
    return <DraggableList {...props} ref={keepRow} />;
  }

  return (
    <PressMovesProvider
      value={{
        ...moves,
        onPointerLeave: loadDrag,
        onPress: (id) => {
          loadDrag();
          moves.onPress(id);
        },
      }}
    >
      <SortableRows {...rest} items={items} ref={keepRow} wrap={PressedRow} />
    </PressMovesProvider>
  );
}
