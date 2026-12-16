/**
 * Where each lesson-map idea sits around the map's center. With three or more ideas they surround
 * it and are read clockwise from the top right, as a mind map is: the first above the center on the
 * end side, the next ones down that side, a last one without a pair centered at the bottom, then
 * up the start side to the last, above the center. One or two ideas sit under the center in reading
 * order. The strip's mini map and the end mind map both place ideas this way.
 */
export type IdeaSlot = { column: -1 | 0 | 1; row: number };

const IDEAS_ABOVE_CENTER = 2;

function slotsUnderCenter(count: number): IdeaSlot[] {
  return count === 1
    ? [{ column: 0, row: 1 }]
    : [
        { column: -1, row: 1 },
        { column: 1, row: 1 },
      ];
}

function slotsAroundCenter(count: number): IdeaSlot[] {
  const below = count - IDEAS_ABOVE_CENTER;
  const pairRows = Array.from({ length: Math.floor(below / 2) }, (_, index) => index + 1);
  const lastAlone: IdeaSlot[] = below % 2 === 1 ? [{ column: 0, row: pairRows.length + 1 }] : [];

  return [
    { column: 1, row: -1 },
    ...pairRows.map((row): IdeaSlot => ({ column: 1, row })),
    ...lastAlone,
    ...pairRows.toReversed().map((row): IdeaSlot => ({ column: -1, row })),
    { column: -1, row: -1 },
  ];
}

export function getIdeaSlots(count: number): IdeaSlot[] {
  if (count <= 0) {
    return [];
  }

  return count > IDEAS_ABOVE_CENTER ? slotsAroundCenter(count) : slotsUnderCenter(count);
}

/** The rows the slots span, the center's row (0) included. */
export function getSlotRows(slots: readonly IdeaSlot[]): { first: number; last: number } {
  const rows = slots.map((slot) => slot.row);
  return { first: Math.min(0, ...rows), last: Math.max(0, ...rows) };
}
