import { type DataTableSearchRequest } from "@zoonk/ai/tasks/data-tables/find-data-table";
import { normalizeString } from "@zoonk/utils/string";

type KeyFields = Pick<
  DataTableSearchRequest,
  | "country"
  | "geography"
  | "language"
  | "measure"
  | "period"
  | "population"
  | "publication"
  | "publisher"
>;

function normalizePart(part: string | null): string {
  return normalizeString(part ?? "")
    .replaceAll(/[^\p{L}\p{N}]+/gu, " ")
    .trim();
}

/** Requests written apart (case, accents, punctuation) for the same data share one key. */
export function toDataTableKey(request: KeyFields): string {
  return [
    request.country.toUpperCase(),
    request.language.toLowerCase(),
    request.publisher,
    request.publication,
    request.measure,
    request.population,
    request.geography,
    request.period,
  ]
    .map((part) => normalizePart(part))
    .join("|");
}

/** Lessons and sets naming the same data at once join one run. */
export function getDataTableLookupToken(request: KeyFields): string {
  return `data-table:${toDataTableKey(request)}`;
}

/** Data can be looked up only with its publisher, publication, measure, period and official sites. */
export function canLookUpDataTable(request: DataTableSearchRequest): boolean {
  return (
    /^[A-Za-z]{2}$/u.test(request.country) &&
    /^[a-z]{2,3}(?:-[a-z0-9]{2,4})?$/iu.test(request.language) &&
    [request.publisher, request.publication, request.measure, request.period].every(
      (part) => normalizePart(part).length > 0,
    ) &&
    request.officialDomains.length > 0 &&
    request.queries.length > 0
  );
}
