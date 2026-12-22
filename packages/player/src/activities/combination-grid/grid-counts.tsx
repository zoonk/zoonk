"use client";

import { useExtracted } from "next-intl";
import { type GridFill, sameCell, traitCounts } from "./grid-model";
import { type GridTraits } from "./grid-parts";

/** What the counts say: the check's result, or the right squares once checked. */
export type GridCountsSay = { counted: number | null; expected: readonly string[] };

/** The squares draw their counts; this says them to a screen reader as they change. */
export function GridCounts({
  fill,
  outputName,
  says,
  traits,
}: {
  fill: GridFill;
  outputName: string | null;
  says: GridCountsSay | null;
  traits: GridTraits;
}) {
  const t = useExtracted();
  const total = fill.length;

  function text({ counted, expected }: GridCountsSay) {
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
    });
  }

  return (
    <p aria-live="polite" className="sr-only">
      {says && text(says)}
    </p>
  );
}
