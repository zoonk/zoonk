"use client";

import { cn } from "@zoonk/ui/lib/utils";
import { useExtracted } from "next-intl";
import { type GridFill, sameCell, traitCounts } from "./grid-model";
import { type GridTraits } from "./grid-parts";

export function GridCaption({
  className,
  counted,
  expected,
  fill,
  outputName,
  traits,
}: {
  className?: string;
  counted: number | null;
  expected: readonly string[];
  fill: GridFill;
  outputName: string | null;
  traits: GridTraits;
}) {
  const t = useExtracted();
  const total = fill.length;

  function text() {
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
    <p aria-live="polite" className={cn("text-muted-foreground text-sm tabular-nums", className)}>
      {text()}
    </p>
  );
}
