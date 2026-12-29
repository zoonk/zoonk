"use client";

import { createContext, use, useState } from "react";
import { type SortableRow } from "./sortable-list";

type PressMoves = {
  heldId: string | null;
  onKeyDown: (event: React.KeyboardEvent, id: string) => void;
  onPress: (id: string) => void;
};

const PressMovesContext = createContext<(PressMoves & { onPointerLeave: () => void }) | null>(null);

export const PressMovesProvider = PressMovesContext.Provider;

const STEPS: Partial<Record<string, number>> = { ArrowDown: 1, ArrowUp: -1 };

/**
 * Moves rows without the drag code, for as long as it isn't here: a press picks a row up, and the
 * arrows or a press on another row's place move it.
 */
export function usePressMoves({
  ids,
  onReorder,
}: {
  ids: readonly string[];
  onReorder: (ids: string[]) => void;
}): PressMoves {
  const [picked, setPicked] = useState<string | null>(null);
  const heldId = picked !== null && ids.includes(picked) ? picked : null;

  function move(id: string, to: number) {
    if (to >= 0 && to < ids.length && to !== ids.indexOf(id)) {
      onReorder(ids.filter((other) => other !== id).toSpliced(to, 0, id));
    }
  }

  return {
    heldId,
    onKeyDown: (event, id) => {
      const step = STEPS[event.key];

      if (heldId !== id || (!step && event.key !== "Escape")) {
        return;
      }

      event.preventDefault();

      if (step) {
        move(id, ids.indexOf(id) + step);
      } else {
        setPicked(null);
      }
    },
    onPress: (id) => {
      if (heldId !== null && heldId !== id) {
        move(heldId, ids.indexOf(id));
      }

      setPicked(heldId === null ? id : null);
    },
  };
}

export function PressedRow({
  children,
  id,
  row: Row,
}: React.ComponentProps<typeof SortableRow> & { row: typeof SortableRow }) {
  const moves = use(PressMovesContext);
  const isHeld = moves?.heldId === id;

  return (
    <Row
      drag={{
        attributes: { "aria-pressed": isHeld },
        isDragging: isHeld,
        listeners: {
          onClick: () => moves?.onPress(id),
          onKeyDown: (event: React.KeyboardEvent) => moves?.onKeyDown(event, id),
          // A finger lifted, or a mouse that tried to drag the row away.
          onPointerLeave: () => moves?.onPointerLeave(),
        },
      }}
      id={id}
    >
      {children}
    </Row>
  );
}
