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

/**
 * A column of cards on a soft ground, with what adds one more at its foot. It takes a card at its end too, so an empty
 * one can get its first.
 */
export function MovablePart({
  add,
  children,
  ids,
  label,
  part,
}: {
  add?: React.ReactNode;
  children: React.ReactNode;
  ids: readonly string[];
  label: string;
  part: string;
}) {
  const { isOver, setNodeRef } = useDroppable({ data: { label }, id: `${PART}${part}` });

  return (
    <SortableContext items={[...ids]} strategy={verticalListSortingStrategy}>
      <div
        className={cn(
          "bg-muted/60 flex flex-col gap-2 rounded-xl p-2 transition-colors",
          isOver && "bg-muted",
        )}
      >
        <ul className="flex flex-col gap-2 empty:hidden">{children}</ul>
        <div ref={setNodeRef}>{add}</div>
      </div>
    </SortableContext>
  );
}

/** A card somebody drags by its grip, which shows as they reach for it. Whoever has no mouse moves it from what it opens. */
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
    <li
      className={cn(
        "group bg-card ring-foreground/8 relative rounded-lg shadow-xs ring-1",
        isDragging && "z-10 shadow-md",
      )}
      ref={setNodeRef}
      style={{ transform: CSS.Transform.toString(transform), transition }}
    >
      {children}
      <button
        {...attributes}
        {...listeners}
        aria-label={t({
          description: "A button. Drags a row of a list to another place. {item} is the row.",
          message: "Move {item}",
          values: { item: label },
        })}
        className="bg-card text-muted-foreground hover:text-foreground focus-visible:ring-ring/50 absolute inset-y-1 inset-e-1 flex w-9 cursor-grab touch-none items-center justify-center rounded-md opacity-0 outline-none group-hover:opacity-100 focus-visible:opacity-100 focus-visible:ring-[3px] active:cursor-grabbing pointer-coarse:hidden"
        ref={setActivatorNodeRef}
        type="button"
      >
        <GripVerticalIcon aria-hidden="true" className="size-4" />
      </button>
    </li>
  );
}
