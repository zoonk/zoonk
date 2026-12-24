"use client";

import {
  type Announcements,
  type DataRef,
  DndContext,
  type DragEndEvent,
  KeyboardSensor,
  PointerSensor,
  TouchSensor,
  closestCenter,
  useDroppable,
  useSensor,
  useSensors,
} from "@dnd-kit/core";
import {
  SortableContext,
  sortableKeyboardCoordinates,
  useSortable,
  verticalListSortingStrategy,
} from "@dnd-kit/sortable";
import { CSS } from "@dnd-kit/utilities";
import { cn } from "@zoonk/ui/lib/utils";
import { GripVerticalIcon } from "lucide-react";
import { useExtracted } from "next-intl";
import { useId } from "react";
import { ListGroup } from "./list-group";
import { useDragWords } from "./use-drag-words";

const POINTER_DISTANCE = 5;
const TOUCH_DELAY_MS = 200;

const PART = "part:";

/** Where a row was dropped: on another one, or in a part with none under it. */
export type RowMove = { id: string; overId?: string; part?: string };

const labelOf = (thing: { data: DataRef } | null) => String(thing?.data.current?.label ?? "");

function useAnnouncements(): Announcements {
  const t = useExtracted();
  const { cancelled } = useDragWords();

  return {
    onDragCancel: ({ active }) => cancelled(labelOf(active)),
    onDragEnd: ({ active, over }) =>
      over
        ? t("{item} dropped at {place}.", { item: labelOf(active), place: labelOf(over) })
        : cancelled(labelOf(active)),
    onDragOver: ({ active, over }) =>
      over ? t("{item} is over {place}.", { item: labelOf(active), place: labelOf(over) }) : "",
    onDragStart: ({ active }) => t("Picked up {item}.", { item: labelOf(active) }),
  };
}

/** Rows in several titled parts, moved inside one or from one to another by the handle at their end. */
export function MovableRows({
  children,
  onMove,
}: {
  children: React.ReactNode;
  onMove: (move: RowMove) => void;
}) {
  const id = useId();
  const announcements = useAnnouncements();
  const { instructions } = useDragWords();

  const sensors = useSensors(
    useSensor(PointerSensor, { activationConstraint: { distance: POINTER_DISTANCE } }),
    useSensor(TouchSensor, {
      activationConstraint: { delay: TOUCH_DELAY_MS, tolerance: POINTER_DISTANCE },
    }),
    useSensor(KeyboardSensor, { coordinateGetter: sortableKeyboardCoordinates }),
  );

  const drop = ({ active, over }: DragEndEvent) => {
    const overId = over && String(over.id);

    if (!overId || overId === active.id) {
      return;
    }

    onMove(
      overId.startsWith(PART)
        ? { id: String(active.id), part: overId.slice(PART.length) }
        : { id: String(active.id), overId },
    );
  };

  return (
    <DndContext
      accessibility={{ announcements, screenReaderInstructions: instructions }}
      collisionDetection={closestCenter}
      id={id}
      onDragEnd={drop}
      sensors={sensors}
    >
      {children}
    </DndContext>
  );
}

/** One part. It takes a row at its end too, so an empty one can get its first. */
export function MovablePart({
  children,
  ids,
  label,
  part,
}: {
  children: React.ReactNode;
  ids: readonly string[];
  /** The part's title, said when a row is over it. */
  label: string;
  part: string;
}) {
  const { isOver, setNodeRef } = useDroppable({ data: { label }, id: `${PART}${part}` });

  return (
    <SortableContext items={[...ids]} strategy={verticalListSortingStrategy}>
      <ListGroup>{children}</ListGroup>
      <div
        className={cn(
          "h-3 rounded-md",
          ids.length === 0 && "h-11 border border-dashed",
          isOver && "bg-muted",
        )}
        ref={setNodeRef}
      />
    </SortableContext>
  );
}

/** A row and the handle that moves it, which is a button of its own beside whatever the row opens. */
export function MovableRow({
  children,
  id,
  label,
}: {
  children: React.ReactNode;
  id: string;
  /** What the row is, for its handle's name and for what's said while it moves. */
  label: string;
}) {
  const t = useExtracted();

  const {
    attributes,
    isDragging,
    listeners,
    setActivatorNodeRef,
    setNodeRef,
    transform,
    transition,
  } = useSortable({ data: { label }, id });

  return (
    <div
      className={cn(
        "bg-background relative flex items-center gap-1",
        isDragging && "z-10 rounded-lg shadow-md",
      )}
      ref={setNodeRef}
      style={{ transform: CSS.Transform.toString(transform), transition }}
    >
      <div className="min-w-0 flex-1">{children}</div>
      <button
        {...attributes}
        {...listeners}
        aria-label={t({
          description: "A button. Drags a row of a list to another place. {item} is the row.",
          message: "Move {item}",
          values: { item: label },
        })}
        className="text-muted-foreground/60 hover:text-foreground focus-visible:ring-ring/50 hit-area edge relative -me-(--edge-pull) flex size-(--control-size) shrink-0 cursor-grab touch-none items-center justify-center rounded-md outline-none [--control-size:--spacing(8)] focus-visible:ring-[3px] active:cursor-grabbing"
        ref={setActivatorNodeRef}
        type="button"
      >
        <GripVerticalIcon aria-hidden="true" className="size-4" />
      </button>
    </div>
  );
}
