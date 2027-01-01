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
  horizontalListSortingStrategy,
  sortableKeyboardCoordinates,
  useSortable,
  verticalListSortingStrategy,
} from "@dnd-kit/sortable";
import { CSS } from "@dnd-kit/utilities";
import { useExtracted } from "next-intl";
import { useId } from "react";
import { useSpokenText } from "../rich-text/use-spoken-text";
import {
  type SortableItem,
  type SortableListProps,
  type SortableRow,
  SortableRows,
} from "./sortable-list";

const POINTER_DISTANCE = 5;
const TOUCH_DELAY_MS = 200;

export function useRowSensors() {
  return useSensors(
    useSensor(PointerSensor, { activationConstraint: { distance: POINTER_DISTANCE } }),
    useSensor(TouchSensor, {
      activationConstraint: { delay: TOUCH_DELAY_MS, tolerance: POINTER_DISTANCE },
    }),
    useSensor(KeyboardSensor, { coordinateGetter: sortableKeyboardCoordinates }),
  );
}

export function useDragInstructions(): ScreenReaderInstructions {
  const t = useExtracted();

  return {
    draggable: t(
      "To move an item, press Space or Enter, use the arrow keys to move it, then press Space or Enter again to drop it. Press Escape to cancel.",
    ),
  };
}

function useSortableAnnouncements(items: readonly SortableItem[]): Announcements {
  const t = useExtracted();
  const spoken = useSpokenText();

  const labelOf = (id: string | number) =>
    spoken.inline(items.find((item) => item.id === String(id))?.label ?? "");

  const positionOf = (id: string | number) => items.findIndex((item) => item.id === String(id)) + 1;

  return {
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
  };
}

export function DraggableRow({
  children,
  id,
  row: Row,
}: React.ComponentProps<typeof SortableRow> & { row: typeof SortableRow }) {
  const { attributes, isDragging, listeners, setNodeRef, transform, transition } = useSortable({
    id,
  });

  return (
    <Row
      drag={{
        attributes,
        isDragging,
        listeners,
        setNodeRef,
        style: { transform: CSS.Transform.toString(transform), transition },
      }}
      id={id}
    >
      {children}
    </Row>
  );
}

export function DraggableList({ onReorder, ...props }: SortableListProps) {
  const { items } = props;
  const dndId = useId();
  const announcements = useSortableAnnouncements(items);
  const instructions = useDragInstructions();

  const sensors = useRowSensors();

  function handleDragEnd({ active, over }: DragEndEvent) {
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
      <SortableContext
        items={items.map((item) => item.id)}
        strategy={
          props.variant === "strip" ? horizontalListSortingStrategy : verticalListSortingStrategy
        }
      >
        <SortableRows {...props} wrap={DraggableRow} />
      </SortableContext>
    </DndContext>
  );
}
