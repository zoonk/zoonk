"use client";

import { useExtracted } from "next-intl";
import { type GridFill, sameCell, traitCounts } from "./grid-model";
import { type GridTraits } from "./grid-parts";

/** What the caption counts: the check's result, or the right squares once checked. */
export type GridCaptionSays = { counted: number | null; expected: readonly string[] };

/** `says` in the room of the tallest of `room`, so what it says before and after the check takes the same room. */
export function GridCaption({
  fill,
  outputName,
  room,
  says,
  traits,
}: {
  fill: GridFill;
  outputName: string | null;
  room: readonly GridCaptionSays[];
  says: GridCaptionSays | null;
  traits: GridTraits;
}) {
  const t = useExtracted();
  const total = fill.length;

  function text({ counted, expected }: GridCaptionSays) {
    if (counted !== null && outputName !== null) {
      return t({
        description:
          'How many squares of the grid show one result, such as "Squares showing 7: 6 of 36". {what} is that result.',
        message: "Squares showing {what}: {count} of {total}",
        values: { count: String(counted), total: String(total), what: outputName },
      });
    }

    if (expected.length > 0) {
      const right = fill.filter(
        (cell, index) => cell !== null && sameCell(cell, expected[index] ?? ""),
      ).length;

      return t(
        "{count} of {total, plural, =0 {# squares} one {# square} other {# squares}} right",
        { count: String(right), total },
      );
    }

    if (!traits) {
      const filled = fill.filter((cell) => cell !== null).length;

      return t(
        "{count} of {total, plural, =0 {# squares} one {# square} other {# squares}} filled",
        { count: String(filled), total },
      );
    }

    const counts = traitCounts(fill);

    return t("{dominant}: {dominantCount} of {total} · {recessive}: {recessiveCount} of {total}", {
      dominant: traits.dominant,
      dominantCount: String(counts.dominant),
      recessive: traits.recessive,
      recessiveCount: String(counts.recessive),
      total: String(total),
    }).replace(" · ", " · ");
  }

  const held = [...new Set(room.map((state) => text(state)))];

  return (
    <div className="text-muted-foreground grid text-sm text-balance tabular-nums *:col-start-1 *:row-start-1">
      {held.map((words) => (
        <p
          aria-hidden="true"
          className="invisible before:content-[attr(data-label)]"
          data-label={words}
          key={words}
        />
      ))}

      <p aria-live="polite">{says && text(says)}</p>
    </div>
  );
}
