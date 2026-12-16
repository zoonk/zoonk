import { type WritingEvidence } from "@zoonk/ai/tasks/grading/grade-essay";
import { type WritingQuoteLookup, createWritingQuoteLookup } from "./writing-quotes";
import { type SheetBasis, type SheetRow, listWritingRows } from "./writing-sheet";

export type RowMark = {
  quote: string | null;
  reported: number;
  row: SheetRow;
  verified: number | null;
};

function countDistinctPassages(
  quotes: readonly (string | null)[],
  lookup: WritingQuoteLookup,
): number {
  const spans = quotes
    .flatMap((quote) => lookup.locate(quote) ?? [])
    .toSorted((first, second) => first.end - second.end);

  return spans.reduce(
    (kept, span) => (span.start >= kept.end ? { count: kept.count + 1, end: span.end } : kept),
    { count: 0, end: 0 },
  ).count;
}

function countElements({
  elements,
  lookup,
  row,
}: {
  elements: WritingEvidence["elements"];
  lookup: WritingQuoteLookup;
  row: SheetRow;
}): number {
  if (!row.parts) {
    return countDistinctPassages(
      elements.map(({ quote }) => quote),
      lookup,
    );
  }

  const named = new Set(row.parts.map(({ id }) => id));

  return new Set(
    elements.flatMap(({ part, quote }) =>
      part !== null && named.has(part) && lookup.locate(quote) ? [part] : [],
    ),
  ).size;
}

function highestCountedAward({
  award,
  count,
  row,
}: {
  award: number;
  count: number;
  row: SheetRow;
}) {
  return row.awards.findLastIndex(
    (candidate, index) => index <= award && (candidate.count ?? 0) <= count,
  );
}

/**
 * A key's aspect above its lowest award needs a passage found in the answer, or earns the lowest.
 * A scale row's award judges the whole answer, so its passage only illustrates it. A row reported
 * missing or twice stays unverified.
 */
export function markWritingRows({
  basis,
  eligible,
  evidence,
}: {
  basis: SheetBasis;
  eligible: string;
  evidence: Pick<WritingEvidence, "awards" | "elements">;
}): RowMark[] {
  const lookup = createWritingQuoteLookup(eligible);
  const reports = Map.groupBy(evidence.awards, ({ row }) => row);
  const elements = Map.groupBy(evidence.elements, ({ row }) => row);

  return listWritingRows(basis).map((row, index): RowMark => {
    const own = reports.get(index) ?? [];
    const [report] = own;
    const unsupported = row.kind === "aspect" ? 0 : null;

    if (own.length !== 1 || !report || report.award >= row.awards.length) {
      return { quote: null, reported: 0, row, verified: unsupported };
    }

    if (report.award > 0 && row.kind === "aspect" && !lookup.locate(report.quote)) {
      return { quote: null, reported: report.award, row, verified: 0 };
    }

    const count = countElements({ elements: elements.get(index) ?? [], lookup, row });
    const verified = Math.max(0, highestCountedAward({ award: report.award, count, row }));
    return { quote: report.quote, reported: report.award, row, verified };
  });
}
