"use client";

import {
  type Announcements,
  type DataRef,
  DndContext,
  type DragEndEvent,
  closestCenter,
  useDroppable,
} from "@dnd-kit/core";
import { SortableContext, useSortable, verticalListSortingStrategy } from "@dnd-kit/sortable";
import { CSS } from "@dnd-kit/utilities";
import { cn } from "@zoonk/ui/lib/utils";
import { GripVerticalIcon } from "lucide-react";
import { useExtracted } from "next-intl";
import { useId } from "react";
import { ListGroup } from "./list-group";
import { useDragInstructions, useRowSensors } from "./sortable-list-drag";

const PART = "part:";

/** Where a row was dropped: on another one, or in a part with none under it. */
export type RowMove = { id: string; overId?: string; part?: string };

const labelOf = (thing: { data: DataRef } | null) => String(thing?.data.current?.label ?? "");

function useAnnouncements(): Announcements {
  const t = useExtracted();

  const cancelled = (item: string) => t("Stopped moving {item}. It stays where it was.", { item });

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

export function MovableRows({
  children,
  onMove,
}: {
  children: React.ReactNode;
  onMove: (move: RowMove) => void;
}) {
  const id = useId();
  const announcements = useAnnouncements();
  const instructions = useDragInstructions();
  const sensors = useRowSensors();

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

/** It takes a row at its end too, so an empty part can get its first. */
export function MovablePart({
  children,
  ids,
  label,
  part,
}: {
  children: React.ReactNode;
  ids: readonly string[];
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

export function MovableRow({
  children,
  id,
  label,
}: {
  children: React.ReactNode;
  id: string;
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
