"use client";

import {
  type Announcements,
  DndContext,
  type DragEndEvent,
  type DragOverEvent,
  type UniqueIdentifier,
  closestCenter,
  useDroppable,
} from "@dnd-kit/core";
import { SortableContext, arrayMove, verticalListSortingStrategy } from "@dnd-kit/sortable";
import { useExtracted } from "next-intl";
import { Fragment, useId, useState } from "react";
import { useSpokenText } from "../rich-text/use-spoken-text";
import { type SortableGroup, SortableGroupRows, type SortableGroupsProps } from "./sortable-groups";
import { DraggableRow, useDragInstructions, useRowSensors } from "./sortable-list-drag";

type Groups = readonly SortableGroup[];

/** Where a row is, or an empty group by its own id. */
function findPlace(groups: Groups, id: UniqueIdentifier | undefined) {
  const groupIndex = groups.findIndex(
    (group) => group.id === id || group.items.some((item) => item.id === id),
  );

  const group = groups[groupIndex];
  return group && { group, groupIndex, index: group.items.findIndex((item) => item.id === id) };
}

/** The groups with a row held over another one put in there, before or after the row under it. */
function enterGroup(groups: Groups, { active, over }: DragOverEvent): Groups {
  const [from, to] = [findPlace(groups, active.id), findPlace(groups, over?.id)];
  const item = from?.group.items[from.index];

  if (!over || !item || !to || from.group.id === to.group.id) {
    return groups;
  }

  const held = active.rect.current.translated;
  const below = held ? held.top + held.height / 2 - (over.rect.top + over.rect.height / 2) : 0;
  // The keyboard puts it right on the other row, so it enters at the end it comes from.
  const isAfter = below === 0 ? from.groupIndex > to.groupIndex : below > 0;
  const index = Math.max(to.index, 0) + (to.index >= 0 && isAfter ? 1 : 0);

  return groups.map((group) => {
    if (group.id === from.group.id) {
      return { ...group, items: group.items.filter(({ id }) => id !== item.id) };
    }

    return group.id === to.group.id
      ? { ...group, items: group.items.toSpliced(index, 0, item) }
      : group;
  });
}

function useGroupAnnouncements(groups: Groups): Announcements {
  const t = useExtracted();
  const spoken = useSpokenText();

  const read = (activeId: UniqueIdentifier, placeId: UniqueIdentifier = activeId) => {
    const [held, place] = [findPlace(groups, activeId), findPlace(groups, placeId)];

    return {
      group: spoken.inline(place?.group.label ?? ""),
      item: spoken.inline(held?.group.items[held.index]?.label ?? ""),
      position: String(Math.max(place?.index ?? 0, 0) + 1),
    };
  };

  return {
    onDragCancel: ({ active }) =>
      t("Stopped moving {item}. It stays where it was.", { item: read(active.id).item }),
    onDragEnd: ({ active, over }) =>
      t("{item} dropped at position {position} of {group}.", read(active.id, over?.id)),
    onDragOver: ({ active, over }) =>
      t("{item} is over position {position} of {group}.", read(active.id, over?.id)),
    onDragStart: ({ active }) =>
      t("Picked up {item} at position {position} of {group}.", read(active.id)),
  };
}

function DroppableRows({
  group,
  renderItem,
}: Pick<SortableGroupsProps, "renderItem"> & { group: SortableGroup }) {
  const { isOver, setNodeRef } = useDroppable({ disabled: group.items.length > 0, id: group.id });

  return (
    <SortableContext
      id={group.id}
      items={group.items.map((item) => item.id)}
      strategy={verticalListSortingStrategy}
    >
      <SortableGroupRows
        group={group}
        isOver={isOver}
        ref={setNodeRef}
        renderItem={renderItem}
        wrap={DraggableRow}
      />
    </SortableContext>
  );
}

export function DraggableGroups({ groups, onMove, renderGroup, renderItem }: SortableGroupsProps) {
  const dndId = useId();
  /** The groups while a row is held. */
  const [held, setHeld] = useState<Groups | null>(null);
  const shown = held ?? groups;
  const announcements = useGroupAnnouncements(shown);
  const screenReaderInstructions = useDragInstructions();
  const sensors = useRowSensors();

  function handleDragEnd({ active, over }: DragEndEvent) {
    const [was, from, to] = [
      findPlace(groups, active.id),
      findPlace(shown, active.id),
      findPlace(shown, over?.id),
    ];

    setHeld(null);

    if (!was || !from) {
      return;
    }

    const isInside = to?.group.id === from.group.id && to.index >= 0;

    const items = isInside
      ? arrayMove([...from.group.items], from.index, to.index)
      : from.group.items;

    const index = items.findIndex(({ id }) => id === active.id);

    if (was.group.id !== from.group.id || was.index !== index) {
      onMove({ groupId: from.group.id, id: String(active.id), index });
    }
  }

  return (
    <DndContext
      accessibility={{ announcements, screenReaderInstructions }}
      collisionDetection={closestCenter}
      id={dndId}
      onDragCancel={() => setHeld(null)}
      onDragEnd={handleDragEnd}
      onDragOver={(event) => setHeld((current) => enterGroup(current ?? groups, event))}
      onDragStart={() => setHeld(groups)}
      sensors={sensors}
    >
      {shown.map((group) => (
        <Fragment key={group.id}>
          {renderGroup(group, <DroppableRows group={group} renderItem={renderItem} />)}
        </Fragment>
      ))}
    </DndContext>
  );
}
