"use client";

import {
  DndContext,
  type DragEndEvent,
  DragOverlay,
  PointerSensor,
  TouchSensor,
  closestCenter,
  useSensor,
  useSensors,
} from "@dnd-kit/core";
import { SortableContext, rectSortingStrategy, useSortable } from "@dnd-kit/sortable";
import { CSS } from "@dnd-kit/utilities";
import { type WordBankOption } from "@zoonk/core/player/contracts/prepare-lesson-data";
import { cn } from "@zoonk/ui/lib/utils";
import { useId, useState } from "react";
import {
  type AnswerAreaProps,
  AnswerWords,
  PlacedWordTile,
  type TileProps,
} from "./arrange-words-answer-area";
import { RomanizationText } from "./romanization-text";
import { WORD_CHIP_CLASS } from "./word-bank-option-content";

function DragOverlayWord({ option }: { option: WordBankOption }) {
  return (
    <div className={cn(WORD_CHIP_CLASS, "bg-background contrast-more:ring-foreground shadow-lg")}>
      <span>{option.tileWord ?? option.word}</span>
      <RomanizationText>{option.romanization}</RomanizationText>
    </div>
  );
}

function DraggableTile(props: TileProps) {
  const { attributes, isDragging, listeners, setNodeRef, transform, transition } = useSortable({
    disabled: props.isLocked,
    id: props.id,
  });

  return (
    <PlacedWordTile
      {...props}
      drag={{
        attributes,
        isDragging,
        listeners,
        setNodeRef,
        style: { transform: CSS.Transform.toString(transform), transition },
      }}
    />
  );
}

export function DraggableAnswerArea(props: AnswerAreaProps) {
  const { isLocked, onDragStart, onMove, placedWords } = props;
  const dndId = useId();
  const [activeId, setActiveId] = useState<string | null>(null);

  const sensors = useSensors(
    useSensor(PointerSensor, { activationConstraint: { distance: 5 } }),
    useSensor(TouchSensor, { activationConstraint: { delay: 200, tolerance: 5 } }),
  );

  const handleDragEnd = ({ active, over }: DragEndEvent) => {
    setActiveId(null);

    if (!over || active.id === over.id) {
      return;
    }

    const from = placedWords.findIndex((placed) => placed.id === String(active.id));
    const to = placedWords.findIndex((placed) => placed.id === String(over.id));

    if (from !== -1 && to !== -1) {
      onMove({ from, to });
    }
  };

  const activeItem = activeId ? placedWords.find((placed) => placed.id === activeId) : null;

  return (
    <DndContext
      collisionDetection={closestCenter}
      id={dndId}
      onDragCancel={() => setActiveId(null)}
      onDragEnd={handleDragEnd}
      onDragStart={(event) => {
        setActiveId(String(event.active.id));
        onDragStart();
      }}
      sensors={isLocked ? undefined : sensors}
    >
      <SortableContext
        items={placedWords.map((placed) => placed.id)}
        strategy={rectSortingStrategy}
      >
        <AnswerWords {...props} tile={DraggableTile} />
      </SortableContext>

      <DragOverlay>{activeItem && <DragOverlayWord option={activeItem} />}</DragOverlay>
    </DndContext>
  );
}
