import { type Moves } from "../courses/change-menu";

/** What moves one row of a list a place up or down, where there's a place to go. */
export function listMoves({
  ids,
  index,
  onMove,
}: {
  ids: readonly string[];
  index: number;
  onMove: (ids: string[]) => void;
}): Moves {
  const moveTo = (place: number) => {
    const id = ids[index];

    if (id) {
      onMove(ids.toSpliced(index, 1).toSpliced(place, 0, id));
    }
  };

  return {
    onDown: index < ids.length - 1 ? () => moveTo(index + 1) : undefined,
    onUp: index > 0 ? () => moveTo(index - 1) : undefined,
  };
}
