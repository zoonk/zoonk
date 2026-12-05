"use client";

import {
  type Announcements,
  DndContext,
  type DragEndEvent,
  KeyboardSensor,
  PointerSensor,
  type ScreenReaderInstructions,
  TouchSensor,
  closestCenter,
  useSensor,
  useSensors,
} from "@dnd-kit/core";
import {
  SortableContext,
  arrayMove,
  sortableKeyboardCoordinates,
  useSortable,
  verticalListSortingStrategy,
} from "@dnd-kit/sortable";
import { CSS } from "@dnd-kit/utilities";
import { cn } from "@zoonk/ui/lib/utils";
import { GripVertical } from "lucide-react";
import { useExtracted } from "next-intl";
import { useId } from "react";
import { SpokenMath } from "../rich-text/spoken-math";
import { useSpokenText } from "../rich-text/use-spoken-text";

type SortableItem = { id: string; label: string };

const POINTER_DISTANCE = 5;
const TOUCH_DELAY_MS = 200;

function useSortableAnnouncements(items: readonly SortableItem[]): {
  announcements: Announcements;
  instructions: ScreenReaderInstructions;
} {
  const t = useExtracted();
  const spoken = useSpokenText();

  const labelOf = (id: string | number) =>
    spoken.inline(items.find((item) => item.id === String(id))?.label ?? "");

  const positionOf = (id: string | number) => items.findIndex((item) => item.id === String(id)) + 1;

  return {
    announcements: {
      onDragCancel: ({ active }) =>
        t("Stopped moving {item}. It stays where it was.", { item: labelOf(active.id) }),
      onDragEnd: ({ active, over }) =>
        t("{item} dropped at position {position}.", {
          item: labelOf(active.id),
          position: String(positionOf(over?.id ?? active.id)),
        }),
      onDragOver: ({ active, over }) =>
        t("{item} is over position {position}.", {
          item: labelOf(active.id),
          position: String(positionOf(over?.id ?? active.id)),
        }),
      onDragStart: ({ active }) =>
        t("Picked up {item} at position {position}.", {
          item: labelOf(active.id),
          position: String(positionOf(active.id)),
        }),
    },
    instructions: {
      draggable: t(
        "To move an item, press Space or Enter, use the arrow keys to move it, then press Space or Enter again to drop it. Press Escape to cancel.",
      ),
    },
  };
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

function SortableRow({
  children,
  disabled,
  id,
}: {
  children: React.ReactNode;
  disabled?: boolean;
  id: string;
}) {
  const { attributes, isDragging, listeners, setNodeRef, transform, transition } = useSortable({
    disabled,
    id,
  });

  return (
    <li
      className={cn(ROW_CLASS, isDragging && "relative z-10 shadow-md")}
      data-slides={id}
      ref={setNodeRef}
      style={{ transform: CSS.Transform.toString(transform), transition }}
    >
      <button
        {...attributes}
        {...listeners}
        className={cn(
          ROW_FACE_CLASS,
          "focus-visible:ring-ring/50 touch-none outline-none select-none focus-visible:ring-[3px]",
          !disabled && "hover:bg-accent cursor-grab active:cursor-grabbing",
        )}
        disabled={disabled}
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

export function SortableList({
  disabled,
  items,
  label,
  onReorder,
  renderItem,
}: {
  disabled?: boolean;
  items: readonly SortableItem[];
  label: string;
  onReorder: (ids: string[]) => void;
  renderItem: (item: SortableItem, index: number) => React.ReactNode;
}) {
  const dndId = useId();
  const { announcements, instructions } = useSortableAnnouncements(items);

  const sensors = useSensors(
    useSensor(PointerSensor, { activationConstraint: { distance: POINTER_DISTANCE } }),
    useSensor(TouchSensor, {
      activationConstraint: { delay: TOUCH_DELAY_MS, tolerance: POINTER_DISTANCE },
    }),
    useSensor(KeyboardSensor, { coordinateGetter: sortableKeyboardCoordinates }),
  );

  function handleDragEnd({ active, over }: DragEndEvent) {
    if (disabled) {
      return;
    }

    const ids = items.map((item) => item.id);
    const [from, to] = [ids.indexOf(String(active.id)), ids.indexOf(String(over?.id))];

    if (from !== -1 && to !== -1 && from !== to) {
      onReorder(arrayMove(ids, from, to));
    }
  }

  return (
    <DndContext
      accessibility={{ announcements, screenReaderInstructions: instructions }}
      collisionDetection={closestCenter}
      id={dndId}
      onDragEnd={handleDragEnd}
      sensors={sensors}
    >
      <SortableContext items={items.map((item) => item.id)} strategy={verticalListSortingStrategy}>
        <ol aria-label={label} className="flex flex-col gap-2" data-slot="activity-sortable-list">
          {items.map((item, index) => (
            <SortableRow disabled={disabled} id={item.id} key={item.id}>
              {renderItem(item, index)}
            </SortableRow>
          ))}
        </ol>
      </SortableContext>
    </DndContext>
  );
}
